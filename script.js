// Water Filtration & Pumping System - Interactive Dashboard
class WaterSystemDashboard {
    constructor() {
        this.sensorData = {
            ph: { value: 7.2, status: 'Optimal', min: 0, max: 14 },
            level: { value: 75, status: 'Good', min: 0, max: 100 },
            moisture: { value: 45, status: 'Good', min: 0, max: 100 },
            pump1: { status: 'OFF' },
            pump2: { status: 'OFF' }
        };
        
        this.charts = {};
        this.isRunning = false;
        this.dbAvailable = false; // set true after a successful fetch
        this.sseActive = false;
        this.apiUrl = 'api/sensor_data.php';
        // Raw ADC calibration from ESP32 sketch (approximate)
        this.soilWetRaw = 1900; // wetter → lower value
        this.soilDryRaw = 2600; // drier  → higher value
        // Tank geometry and pump thresholds (cm)
        this.tankHeightCm = 20.0;    // total internal height of tank
        this.tankVolumeL  = 12.0;    // total volume in liters
        this.pumpStopCm   = 4.0;     // pump stops when distance < 4cm (near full)
        this.pumpStartCm  = 5.0;     // pump starts when distance >= 5cm (lower level)
        this.init();
    }

    startSSE() {
        if (!('EventSource' in window)) return;
        try {
            const src = new EventSource('api/realtime.php');
            src.onopen = () => {
                this.sseActive = true;
                this.dbAvailable = true;
                console.log('SSE connected');
            };
            src.onmessage = (e) => {
                try {
                    const payload = JSON.parse(e.data);
                    if (payload && payload.success && payload.data) {
                        this.updateSensorDataFromDB(payload.data);
                        this.updateCharts();
                    }
                } catch (_) {}
            };
            src.onerror = () => {
                console.warn('SSE error; falling back to polling');
                this.sseActive = false;
                // Keep polling; browser will try to reconnect
            };
        } catch (err) {
            console.warn('SSE not available:', err);
        }
    }

    init() {
        this.setupEventListeners();
        this.initializeCharts();
        this.loadInitialData();
        this.startSSE();
        this.startDataLoop();
        this.setupNavigation();
        this.animateOnScroll();
    }

    setupEventListeners() {
        // Mobile navigation
        const hamburger = document.querySelector('.hamburger');
        const navMenu = document.querySelector('.nav-menu');

        if (hamburger && navMenu) {
            hamburger.addEventListener('click', () => {
                hamburger.classList.toggle('active');
                navMenu.classList.toggle('active');
            });

            // Close menu when clicking on a link
            document.querySelectorAll('.nav-menu a').forEach(link => {
                link.addEventListener('click', () => {
                    hamburger.classList.remove('active');
                    navMenu.classList.remove('active');
                });
            });
        }

        // Smooth scrolling for CTA button
        const ctaButton = document.querySelector('.cta-button');
        if (ctaButton) {
            ctaButton.addEventListener('click', (e) => {
                e.preventDefault();
                this.scrollToSection('dashboard');
            });
        }
    }

    setupNavigation() {
        // Smooth scrolling for navigation links
        document.querySelectorAll('a[href^="#"]').forEach(anchor => {
            anchor.addEventListener('click', (e) => {
                e.preventDefault();
                const targetId = anchor.getAttribute('href').substring(1);
                this.scrollToSection(targetId);
            });
        });

        // Navbar background on scroll
        window.addEventListener('scroll', () => {
            const navbar = document.querySelector('.navbar');
            if (window.scrollY > 100) {
                navbar.style.background = 'rgba(255, 255, 255, 0.98)';
                navbar.style.boxShadow = '0 2px 20px rgba(0, 0, 0, 0.1)';
            } else {
                navbar.style.background = 'rgba(255, 255, 255, 0.95)';
                navbar.style.boxShadow = 'none';
            }
        });
    }

    scrollToSection(sectionId) {
        const section = document.getElementById(sectionId);
        if (section) {
            const offsetTop = section.offsetTop - 80; // Account for fixed navbar
            window.scrollTo({
                top: offsetTop,
                behavior: 'smooth'
            });
        }
    }

    initializeCharts() {
        this.createPhGauge();
        this.createMoistureGauge();
        this.createPhChart();
        this.createLevelChart();
        this.createMoistureChart();
    }

    createPhGauge() {
        const canvas = document.getElementById('phGauge');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        const radius = 80;

        this.drawGauge(ctx, centerX, centerY, radius, this.sensorData.ph.value, 0, 14, '#0066cc');
    }

    createMoistureGauge() {
        const canvas = document.getElementById('moistureGauge');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        const radius = 60;

        this.drawGauge(ctx, centerX, centerY, radius, this.sensorData.moisture.value, 0, 100, '#4caf50');
    }

    drawGauge(ctx, centerX, centerY, radius, value, min, max, color) {
        // Clear canvas
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

        // Draw background circle
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, Math.PI, 2 * Math.PI);
        ctx.lineWidth = 20;
        ctx.strokeStyle = '#e9ecef';
        ctx.stroke();

        // Calculate angle for value
        const range = max - min;
        const normalizedValue = (value - min) / range;
        const angle = Math.PI + (normalizedValue * Math.PI);

        // Draw value arc
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, Math.PI, angle);
        ctx.lineWidth = 20;
        ctx.strokeStyle = color;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Draw center circle
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius - 30, 0, 2 * Math.PI);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // Draw value text
        ctx.fillStyle = '#2c3e50';
        ctx.font = 'bold 24px Inter';
        ctx.textAlign = 'center';
        ctx.fillText(value.toFixed(1), centerX, centerY + 8);

        // Draw label
        ctx.font = '14px Inter';
        ctx.fillStyle = '#6c757d';
        const label = (color === '#4caf50') ? 'Moisture %' : 'pH';
        ctx.fillText(label, centerX, centerY + 30);
    }

    createPhChart() {
        const canvas = document.getElementById('phChart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        
        // Generate sample data for the last 24 hours
        const data = this.generateTimeSeriesData(24, 6.5, 7.8, 0.1);
        
        this.charts.ph = new Chart(ctx, {
            type: 'line',
            data: {
                labels: data.labels,
                datasets: [{
                    label: 'pH Level',
                    data: data.values,
                    borderColor: '#0066cc',
                    backgroundColor: 'rgba(0, 102, 204, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointBackgroundColor: '#0066cc',
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2,
                    pointRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                aspectRatio: 2.5,
                plugins: {
                    legend: {
                        display: false
                    }
                },
                scales: {
                    y: {
                        beginAtZero: false,
                        min: 6,
                        max: 8,
                        grid: {
                            color: '#e9ecef'
                        },
                        ticks: {
                            color: '#6c757d'
                        }
                    },
                    x: {
                        grid: {
                            display: false
                        },
                        ticks: {
                            color: '#6c757d'
                        }
                    }
                },
                elements: {
                    point: {
                        hoverRadius: 8
                    }
                }
            }
        });
    }

    createLevelChart() {
        const canvas = document.getElementById('levelChart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        
        // Generate sample data for the last 24 hours
        const data = this.generateTimeSeriesData(24, 20, 90, 5);
        
        this.charts.level = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: data.labels,
                datasets: [{
                    label: 'Water Level (%)',
                    data: data.values,
                    backgroundColor: 'rgba(0, 188, 212, 0.8)',
                    borderColor: '#00bcd4',
                    borderWidth: 1,
                    borderRadius: 5,
                    borderSkipped: false
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                aspectRatio: 2.5,
                plugins: {
                    legend: {
                        display: false
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        grid: {
                            color: '#e9ecef'
                        },
                        ticks: {
                            color: '#6c757d',
                            callback: function(value) {
                                return value + '%';
                            }
                        }
                    },
                    x: {
                        grid: {
                            display: false
                        },
                        ticks: {
                            color: '#6c757d'
                        }
                    }
                }
            }
        });
    }

    createMoistureChart() {
        const canvas = document.getElementById('moistureChart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        
        // Generate sample data for the last 24 hours
        const data = this.generateTimeSeriesData(24, 20, 80, 3);
        
        this.charts.moisture = new Chart(ctx, {
            type: 'line',
            data: {
                labels: data.labels,
                datasets: [{
                    label: 'Soil Moisture (%)',
                    data: data.values,
                    borderColor: '#4caf50',
                    backgroundColor: 'rgba(76, 175, 80, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointBackgroundColor: '#4caf50',
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2,
                    pointRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                aspectRatio: 2.5,
                plugins: {
                    legend: {
                        display: false
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        grid: {
                            color: '#e9ecef'
                        },
                        ticks: {
                            color: '#6c757d',
                            callback: function(value) {
                                return value + '%';
                            }
                        }
                    },
                    x: {
                        grid: {
                            display: false
                        },
                        ticks: {
                            color: '#6c757d'
                        }
                    }
                },
                elements: {
                    point: {
                        hoverRadius: 8
                    }
                }
            }
        });
    }

    generateTimeSeriesData(hours, min, max, variance) {
        const labels = [];
        const values = [];
        const now = new Date();
        
        for (let i = hours; i >= 0; i--) {
            const time = new Date(now.getTime() - i * 60 * 60 * 1000);
            labels.push(time.toLocaleTimeString('en-US', { 
                hour: '2-digit', 
                minute: '2-digit' 
            }));
            
            // Generate realistic sensor data with some variation
            const baseValue = (min + max) / 2;
            const variation = (Math.random() - 0.5) * variance;
            const value = Math.max(min, Math.min(max, baseValue + variation));
            values.push(parseFloat(value.toFixed(1)));
        }
        
        return { labels, values };
    }

    async loadInitialData() {
        try {
            // Load latest sensor data from database
            const response = await fetch(`${this.apiUrl}?action=latest&t=${Date.now()}`, { cache: 'no-store' });
            const result = await response.json();
            
            if (result.success) {
                this.updateSensorDataFromDB(result.data);
                this.updateCharts();
                this.dbAvailable = true;
            }
            
            // Load historical data for charts
            const historicalResponse = await fetch(`${this.apiUrl}?action=historical&limit=24&t=${Date.now()}`, { cache: 'no-store' });
            const historicalResult = await historicalResponse.json();
            
            if (historicalResult.success) {
                this.updateChartsFromDB(historicalResult.data);
            }
        } catch (error) {
            console.warn('DB not available on init, using simulation temporarily');
            this.dbAvailable = false;
        }
    }

    updateSensorDataFromDB(data) {
        this.sensorData.ph.value = data.ph_sensor;
        this.sensorData.level.value = this.normalizeLevelPercent(data.ultrasonic);
        this.sensorData.moisture.value = this.normalizeSoilMoisture(data.humidity);
        
        // Calculate pump states directly from sensor readings to ensure accuracy
        // Pump 1: ON when tank is LOW (distance >= 5cm), OFF when FULL (distance <= 4cm)
        const rawDistance = data.ultrasonic;
        if (rawDistance >= this.pumpStartCm) {
            this.sensorData.pump1.status = 'ON';  // Tank is low, pump should be ON
        } else if (rawDistance <= this.pumpStopCm) {
            this.sensorData.pump1.status = 'OFF';  // Tank is full, pump should be OFF
        } else {
            // Between thresholds, maintain current state or use database value
            this.sensorData.pump1.status = data.water_pump1 || 'OFF';
        }
        
        // Pump 2: ON when soil is DRY (raw value > 2600), OFF when WET (raw value < 1900)
        const rawMoisture = data.humidity;
        if (rawMoisture > this.soilDryRaw) {
            this.sensorData.pump2.status = 'ON';  // Soil is dry, pump should be ON
        } else if (rawMoisture < this.soilWetRaw) {
            this.sensorData.pump2.status = 'OFF';  // Soil is wet, pump should be OFF
        } else {
            // Between thresholds, maintain current state or use database value
            this.sensorData.pump2.status = data.water_pump2 || 'OFF';
        }
        
        this.updateStatuses();
        this.updateUI();
    }

    updateChartsFromDB(data) {
        if (this.charts.ph && data.length > 0) {
            const labels = data.map(item => item.timestamp);
            const phValues = data.map(item => item.ph_sensor);
            
            this.charts.ph.data.labels = labels;
            this.charts.ph.data.datasets[0].data = phValues;
            this.charts.ph.update('none');
        }

        if (this.charts.level && data.length > 0) {
            const labels = data.map(item => item.timestamp);
            const levelValues = data.map(item => this.normalizeLevelPercent(item.ultrasonic));
            
            this.charts.level.data.labels = labels;
            this.charts.level.data.datasets[0].data = levelValues;
            this.charts.level.update('none');
        }

        if (this.charts.moisture && data.length > 0) {
            const labels = data.map(item => item.timestamp);
            const moistureValues = data.map(item => this.normalizeSoilMoisture(item.humidity));
            
            this.charts.moisture.data.labels = labels;
            this.charts.moisture.data.datasets[0].data = moistureValues;
            this.charts.moisture.update('none');
        }
    }

    startDataLoop() {
        this.isRunning = true;
        if (!this.dbAvailable) {
            this.updateSensorData();
        }
        
        // Poll every 1 second (SSE still preferred)
        setInterval(async () => {
            if (this.isRunning) {
                try {
                    if (this.sseActive) {
                        return; // SSE drives updates
                    } else if (this.dbAvailable) {
                        const response = await fetch(`${this.apiUrl}?action=latest&t=${Date.now()}`, { cache: 'no-store' });
                        const result = await response.json();
                        if (result.success) {
                            this.updateSensorDataFromDB(result.data);
                            this.updateCharts();
                        } else {
                            console.warn('Fetch ok but no success flag; keeping previous values');
                        }
                    } else {
                        // Try to switch to DB if it becomes available
                        const response = await fetch(`${this.apiUrl}?action=latest&t=${Date.now()}`, { cache: 'no-store' });
                        const result = await response.json();
                        if (result.success) {
                            this.dbAvailable = true;
                            this.updateSensorDataFromDB(result.data);
                            this.updateCharts();
                        } else {
                            this.updateSensorData();
                        }
                    }
                } catch (error) {
                    console.warn('Fetch failed; using simulation this tick');
                    this.dbAvailable = false;
                    this.updateSensorData();
                }
            }
        }, 2000);

        // Periodically refresh historical series (including moisture)
        setInterval(async () => {
            try {
                const historicalResponse = await fetch(`${this.apiUrl}?action=historical&limit=24&t=${Date.now()}`, { cache: 'no-store' });
                const historicalResult = await historicalResponse.json();
                if (historicalResult.success) {
                    this.updateChartsFromDB(historicalResult.data);
                }
            } catch (_) {}
        }, 30000);
    }

    updateSensorData() {
        // Simulate realistic sensor data changes
        this.sensorData.ph.value = this.simulateValue(this.sensorData.ph.value, 6.5, 7.8, 0.1);
        this.sensorData.level.value = this.simulateValue(this.sensorData.level.value, 20, 95, 2);
        this.sensorData.moisture.value = this.simulateValue(this.sensorData.moisture.value, 30, 80, 3);

        // Simulate pump states based on sensor readings (only used when DB not available)
        // Pump 1: ON when tank is LOW (distance >= 5cm), OFF when FULL (distance <= 4cm)
        const simulatedDistance = this.tankHeightCm * (1 - (this.sensorData.level.value / 100));
        if (simulatedDistance >= this.pumpStartCm) {
            this.sensorData.pump1.status = 'ON';  // Tank is low, pump should be ON
        } else if (simulatedDistance <= this.pumpStopCm) {
            this.sensorData.pump1.status = 'OFF';  // Tank is full, pump should be OFF
        }
        
        // Pump 2: ON when soil is DRY (low moisture %), OFF when WET (high moisture %)
        // Convert moisture % back to raw value for comparison
        const simulatedMoistureRaw = this.soilDryRaw - ((this.sensorData.moisture.value / 100) * (this.soilDryRaw - this.soilWetRaw));
        if (simulatedMoistureRaw > this.soilDryRaw) {
            this.sensorData.pump2.status = 'ON';  // Soil is dry, pump should be ON
        } else if (simulatedMoistureRaw < this.soilWetRaw) {
            this.sensorData.pump2.status = 'OFF';  // Soil is wet, pump should be OFF
        }

        // Update status based on values
        this.updateStatuses();
        
        // Update UI
        this.updateUI();
        
        // Update charts
        this.updateCharts();
    }

    simulateValue(current, min, max, variance) {
        const change = (Math.random() - 0.5) * variance;
        const newValue = current + change;
        return Math.max(min, Math.min(max, newValue));
    }

    updateStatuses() {
        // pH status
        if (this.sensorData.ph.value >= 6.5 && this.sensorData.ph.value <= 7.5) {
            this.sensorData.ph.status = 'Optimal';
        } else if (this.sensorData.ph.value >= 6.0 && this.sensorData.ph.value <= 8.0) {
            this.sensorData.ph.status = 'Good';
        } else {
            this.sensorData.ph.status = 'Poor';
        }

        // Water level status
        if (this.sensorData.level.value >= 80) {
            this.sensorData.level.status = 'Excellent';
        } else if (this.sensorData.level.value >= 50) {
            this.sensorData.level.status = 'Good';
        } else if (this.sensorData.level.value >= 20) {
            this.sensorData.level.status = 'Low';
        } else {
            this.sensorData.level.status = 'Critical';
        }

        // Soil moisture status
        if (this.sensorData.moisture.value >= 40 && this.sensorData.moisture.value <= 60) {
            this.sensorData.moisture.status = 'Optimal';
        } else if (this.sensorData.moisture.value >= 30 && this.sensorData.moisture.value <= 70) {
            this.sensorData.moisture.status = 'Good';
        } else if (this.sensorData.moisture.value < 30) {
            this.sensorData.moisture.status = 'Dry';
        } else {
            this.sensorData.moisture.status = 'Wet';
        }
    }

    updateUI() {
        // Update pH values
        const phValue = document.getElementById('phValue');
        const phStatus = document.getElementById('phStatus');
        if (phValue) phValue.textContent = this.sensorData.ph.value.toFixed(1);
        if (phStatus) {
            phStatus.textContent = this.sensorData.ph.status;
            phStatus.className = `status-text ${this.getStatusClass(this.sensorData.ph.status)}`;
        }

        // Update level values
        const levelValue = document.getElementById('levelValue');
        const volumeValue = document.getElementById('volumeValue');
        const waterLevel = document.getElementById('waterLevel');
        if (levelValue) levelValue.textContent = Math.round(this.sensorData.level.value) + '%';
        if (volumeValue) {
            const liters = (this.sensorData.level.value / 100) * this.tankVolumeL;
            volumeValue.textContent = liters.toFixed(1) + 'L';
        }
        if (waterLevel) {
            waterLevel.style.height = this.sensorData.level.value + '%';
            waterLevel.style.background = this.getLevelColor(this.sensorData.level.value);
        }

        // Update moisture values
        const moistureValue = document.getElementById('moistureValue');
        const moistureStatus = document.getElementById('moistureStatus');
        if (moistureValue) moistureValue.textContent = Math.round(this.sensorData.moisture.value) + '%';
        if (moistureStatus) {
            moistureStatus.textContent = this.sensorData.moisture.status;
            moistureStatus.className = `status-text ${this.getStatusClass(this.sensorData.moisture.status)}`;
        }

        // Update pump statuses
        const pump1Status = document.getElementById('pump1Status');
        const pump2Status = document.getElementById('pump2Status');
        if (pump1Status) {
            pump1Status.textContent = this.sensorData.pump1.status;
            pump1Status.className = `status-indicator ${this.sensorData.pump1.status}`;
        }
        if (pump2Status) {
            pump2Status.textContent = this.sensorData.pump2.status;
            pump2Status.className = `status-indicator ${this.sensorData.pump2.status}`;
        }

        // Update gauges
        this.createPhGauge();
        this.createMoistureGauge();
    }

    getStatusClass(status) {
        switch (status.toLowerCase()) {
            case 'excellent':
            case 'optimal':
                return 'excellent';
            case 'good':
                return 'good';
            case 'low':
            case 'poor':
            case 'dry':
            case 'wet':
                return 'warning';
            case 'critical':
                return 'danger';
            default:
                return 'good';
        }
    }

    getLevelColor(level) {
        if (level >= 80) return 'linear-gradient(135deg, #4caf50, #8bc34a)';
        if (level >= 50) return 'linear-gradient(135deg, #00bcd4, #4dabf7)';
        if (level >= 20) return 'linear-gradient(135deg, #ff9800, #ffc107)';
        return 'linear-gradient(135deg, #f44336, #e91e63)';
    }

    updateCharts() {
        // Add new data point to charts
        if (this.charts.ph) {
            const now = new Date();
            const timeLabel = now.toLocaleTimeString('en-US', { 
                hour: '2-digit', 
                minute: '2-digit' 
            });
            
            this.charts.ph.data.labels.push(timeLabel);
            this.charts.ph.data.datasets[0].data.push(this.sensorData.ph.value);
            
            // Keep only last 24 data points
            if (this.charts.ph.data.labels.length > 24) {
                this.charts.ph.data.labels.shift();
                this.charts.ph.data.datasets[0].data.shift();
            }
            
            this.charts.ph.update('none');
        }

        if (this.charts.level) {
            const now = new Date();
            const timeLabel = now.toLocaleTimeString('en-US', { 
                hour: '2-digit', 
                minute: '2-digit' 
            });
            
            this.charts.level.data.labels.push(timeLabel);
            this.charts.level.data.datasets[0].data.push(this.sensorData.level.value);
            
            // Keep only last 24 data points
            if (this.charts.level.data.labels.length > 24) {
                this.charts.level.data.labels.shift();
                this.charts.level.data.datasets[0].data.shift();
            }
            
            this.charts.level.update('none');
        }

        if (this.charts.moisture) {
            const now = new Date();
            const timeLabel = now.toLocaleTimeString('en-US', { 
                hour: '2-digit', 
                minute: '2-digit' 
            });
            
            this.charts.moisture.data.labels.push(timeLabel);
            this.charts.moisture.data.datasets[0].data.push(this.sensorData.moisture.value);
            
            // Keep only last 24 data points
            if (this.charts.moisture.data.labels.length > 24) {
                this.charts.moisture.data.labels.shift();
                this.charts.moisture.data.datasets[0].data.shift();
            }
            
            this.charts.moisture.update('none');
        }
    }

    normalizeSoilMoisture(rawValue) {
        // If already a percent (0-100), return as-is
        if (rawValue <= 100) return Math.max(0, Math.min(100, Number(rawValue)));
        const wet = this.soilWetRaw;
        const dry = this.soilDryRaw;
        if (dry === wet) return 0;
        // Map raw ADC to percentage (100 = wet, 0 = dry)
        const pct = ((dry - rawValue) / (dry - wet)) * 100;
        return Math.max(0, Math.min(100, Math.round(pct)));
    }

    normalizeLevelPercent(distanceValue) {
        const h = this.tankHeightCm;
        // If value looks like centimeters within tank height, map cm -> % full
        if (typeof distanceValue === 'number' && distanceValue >= 0 && distanceValue <= h + 2) {
            const d = Math.max(0, Math.min(h, Number(distanceValue)));
            const pct = ((h - d) / h) * 100; // smaller distance = fuller tank
            return Math.round(pct);
        }
        // Otherwise assume it is already a percent
        return Math.max(0, Math.min(100, Math.round(Number(distanceValue) || 0)));
    }

    animateOnScroll() {
        const observerOptions = {
            threshold: 0.1,
            rootMargin: '0px 0px -50px 0px'
        };

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.style.opacity = '1';
                    entry.target.style.transform = 'translateY(0)';
                }
            });
        }, observerOptions);

        // Observe all sensor cards and sections
        document.querySelectorAll('.sensor-card, .sensor-spec, .chart-container').forEach(el => {
            el.style.opacity = '0';
            el.style.transform = 'translateY(30px)';
            el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
            observer.observe(el);
        });
    }

    // Public methods for external control
    start() {
        this.isRunning = true;
    }

    stop() {
        this.isRunning = false;
    }

    reset() {
        this.sensorData = {
            ph: { value: 7.2, status: 'Optimal', min: 0, max: 14 },
            level: { value: 75, status: 'Good', min: 0, max: 100 },
            moisture: { value: 45, status: 'Good', min: 0, max: 100 },
            pump1: { status: 'OFF' },
            pump2: { status: 'OFF' }
        };
        this.updateUI();
    }
}

// Additional utility functions
function scrollToSection(sectionId) {
    const section = document.getElementById(sectionId);
    if (section) {
        const offsetTop = section.offsetTop - 80;
        window.scrollTo({
            top: offsetTop,
            behavior: 'smooth'
        });
    }
}

// Add CSS for status classes
const style = document.createElement('style');
style.textContent = `
    .status-text.excellent {
        color: #4caf50;
    }
    .status-text.good {
        color: #2196f3;
    }
    .status-text.warning {
        color: #ff9800;
    }
    .status-text.danger {
        color: #f44336;
    }
    
    .sensor-card {
        transition: all 0.3s ease;
    }
    
    .sensor-card:hover {
        transform: translateY(-5px);
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
    }
    
    .water-level {
        transition: height 0.5s ease, background 0.5s ease;
    }
    
    .metric-circle {
        transition: all 0.3s ease;
    }
    
    .metric-circle:hover {
        transform: scale(1.05);
    }
`;
document.head.appendChild(style);

// Initialize the dashboard when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.waterDashboard = new WaterSystemDashboard();
    
    // Add some interactive features
    document.querySelectorAll('.sensor-card').forEach(card => {
        card.addEventListener('mouseenter', () => {
            card.style.transform = 'translateY(-5px) scale(1.02)';
        });
        
        card.addEventListener('mouseleave', () => {
            card.style.transform = 'translateY(0) scale(1)';
        });
    });
    
    // Add click effects to buttons
    document.querySelectorAll('button, .cta-button').forEach(button => {
        button.addEventListener('click', function(e) {
            const ripple = document.createElement('span');
            const rect = this.getBoundingClientRect();
            const size = Math.max(rect.width, rect.height);
            const x = e.clientX - rect.left - size / 2;
            const y = e.clientY - rect.top - size / 2;
            
            ripple.style.width = ripple.style.height = size + 'px';
            ripple.style.left = x + 'px';
            ripple.style.top = y + 'px';
            ripple.classList.add('ripple');
            
            this.appendChild(ripple);
            
            setTimeout(() => {
                ripple.remove();
            }, 600);
        });
    });
});

// Add ripple effect CSS
const rippleStyle = document.createElement('style');
rippleStyle.textContent = `
    .ripple {
        position: absolute;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.6);
        transform: scale(0);
        animation: ripple-animation 0.6s linear;
        pointer-events: none;
    }
    
    @keyframes ripple-animation {
        to {
            transform: scale(4);
            opacity: 0;
        }
    }
    
    button, .cta-button {
        position: relative;
        overflow: hidden;
    }
`;
document.head.appendChild(rippleStyle);
