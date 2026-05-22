/**
 * FunnelInsight - Dashboard Application Logic
 * Performs session reconstruction, real-time filtering, segment breakdown,
 * trend plotting, cohort comparison, and automated insight generation.
 */

// Global State
let rawData = [];
let sessions = []; // Reconstructed sessions (source of truth)
let activeTab = 'overview';
let activeTheme = 'dark';

// Chart.js Instances
let distributionChart = null;
let trendChart = null;

// Dashboard Active Filters
const dashboardFilters = {
    Device: 'All',
    Region: 'All',
    Channel: 'All',
    Product_Category: 'All'
};

// Cohort Comparison Filters
const cohortAFilters = { Device: 'All', Region: 'All', Channel: 'All', Product_Category: 'All' };
const cohortBFilters = { Device: 'Mobile', Region: 'All', Channel: 'All', Product_Category: 'All' };

// Funnel Stages in Order
const funnelStages = ['Browse', 'Add to Cart', 'Checkout', 'Purchase'];

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    setupEventListeners();
    setupUmlEventListeners();
    loadDataset();
    initUmlCanvas();
});

// Theme Management
function initTheme() {
    const savedTheme = localStorage.getItem('funnel-theme') || 'dark';
    setTheme(savedTheme);
}

function setTheme(theme) {
    activeTheme = theme;
    const body = document.body;
    const themeIcon = document.getElementById('theme-icon');
    const themeText = document.getElementById('theme-text');
    
    if (theme === 'light') {
        body.classList.add('light-theme');
        if (themeIcon) themeIcon.setAttribute('data-lucide', 'moon');
        if (themeText) themeText.textContent = 'Dark Mode';
    } else {
        body.classList.remove('light-theme');
        if (themeIcon) themeIcon.setAttribute('data-lucide', 'sun');
        if (themeText) themeText.textContent = 'Light Mode';
    }
    
    localStorage.setItem('funnel-theme', theme);
    if (window.lucide) lucide.createIcons();
    
    // Re-render charts to adjust gridline colors for the new theme
    if (rawData.length > 0) {
        renderOverviewTab();
    }
}

// Event Listeners Setup
function setupEventListeners() {
    // Theme Toggle
    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            setTheme(activeTheme === 'dark' ? 'light' : 'dark');
        });
    }
    
    // Tab Navigation
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            const tabName = item.getAttribute('data-tab');
            switchTab(tabName);
        });
    });
    
    // Dashboard Filters
    const filterSelectors = ['device', 'region', 'channel', 'category'];
    filterSelectors.forEach(type => {
        const selectEl = document.getElementById(`filter-${type}`);
        if (selectEl) {
            selectEl.addEventListener('change', (e) => {
                const key = type === 'category' ? 'Product_Category' : (type.charAt(0).toUpperCase() + type.slice(1));
                dashboardFilters[key] = e.target.value;
                renderOverviewTab();
            });
        }
    });
    
    // Reset Filters Button
    const resetBtn = document.getElementById('reset-filters');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            filterSelectors.forEach(type => {
                const selectEl = document.getElementById(`filter-${type}`);
                if (selectEl) selectEl.value = 'All';
            });
            Object.keys(dashboardFilters).forEach(key => dashboardFilters[key] = 'All');
            renderOverviewTab();
        });
    }

    // Global settings change
    const progressionSel = document.getElementById('global-funnel-progression');
    if (progressionSel) {
        progressionSel.addEventListener('change', () => {
            switchTab(activeTab);
        });
    }

    const windowSel = document.getElementById('global-conversion-window');
    if (windowSel) {
        windowSel.addEventListener('change', () => {
            switchTab(activeTab);
        });
    }

    // Export Buttons
    const exportPdfBtn = document.getElementById('btn-export-pdf');
    if (exportPdfBtn) {
        exportPdfBtn.addEventListener('click', () => {
            window.print();
        });
    }

    const exportCsvBtn = document.getElementById('btn-export-csv');
    if (exportCsvBtn) {
        exportCsvBtn.addEventListener('click', () => {
            exportFunnelCsv();
        });
    }

    // CSV File Uploader Import
    const fileInput = document.getElementById('csv-file-input');
    if (fileInput) {
        fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const statusDot = document.getElementById('data-status-dot');
            const statusText = document.getElementById('data-status-text');
            
            if (statusDot) statusDot.className = 'dataset-dot loading';
            if (statusText) statusText.textContent = `Parsing ${file.name}...`;

            Papa.parse(file, {
                header: true,
                dynamicTyping: true,
                skipEmptyLines: true,
                complete: function(results) {
                    rawData = results.data;
                    processData();
                    populateFilterOptions();
                    
                    if (statusDot) statusDot.className = 'dataset-dot';
                    if (statusText) statusText.textContent = `Imported: ${sessions.length.toLocaleString()} sessions`;
                    
                    resetFiltersToAll();
                    switchTab(activeTab);
                },
                error: function(err) {
                    console.error('Error importing dataset:', err);
                    if (statusDot) {
                        statusDot.className = 'dataset-dot';
                        statusDot.style.backgroundColor = 'var(--danger)';
                    }
                    if (statusText) statusText.textContent = 'Failed to import CSV!';
                }
            });
        });
    }
    
    // Distribution Chart Selection Selector
    const distSelector = document.getElementById('distribution-type');
    if (distSelector) {
        distSelector.addEventListener('change', () => {
            updateDistributionChart();
        });
    }
    
    // Trend Chart Selection Selector
    const trendSelector = document.getElementById('trend-metric');
    if (trendSelector) {
        trendSelector.addEventListener('change', () => {
            updateTrendChart();
        });
    }
    
    // Cohort A Filters Setup
    const cohortAKeys = ['device', 'region', 'channel', 'category'];
    cohortAKeys.forEach(type => {
        const el = document.getElementById(`compare-a-${type}`);
        if (el) {
            el.addEventListener('change', (e) => {
                const key = type === 'category' ? 'Product_Category' : (type.charAt(0).toUpperCase() + type.slice(1));
                cohortAFilters[key] = e.target.value;
                renderComparisonTab();
            });
        }
    });
    
    // Cohort B Filters Setup
    const cohortBKeys = ['device', 'region', 'channel', 'category'];
    cohortBKeys.forEach(type => {
        const el = document.getElementById(`compare-b-${type}`);
        if (el) {
            el.addEventListener('change', (e) => {
                const key = type === 'category' ? 'Product_Category' : (type.charAt(0).toUpperCase() + type.slice(1));
                cohortBFilters[key] = e.target.value;
                renderComparisonTab();
            });
        }
    });
}

// Tab Switching
function switchTab(tabName) {
    activeTab = tabName;
    
    // Update Nav UI
    document.querySelectorAll('.nav-item').forEach(item => {
        if (item.getAttribute('data-tab') === tabName) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });
    
    // Update Tab Content UI
    document.querySelectorAll('.tab-content').forEach(content => {
        if (content.id === `tab-${tabName}`) {
            content.classList.add('active');
        } else {
            content.classList.remove('active');
        }
    });
    
    // Update Subtitles
    const titleEl = document.getElementById('active-tab-title');
    const subtitleEl = document.getElementById('active-tab-subtitle');
    
    if (tabName === 'overview') {
        titleEl.textContent = 'Overview Dashboard';
        subtitleEl.textContent = 'Real-time funnel conversion metrics and behavioral insights.';
        renderOverviewTab();
    } else if (tabName === 'comparison') {
        titleEl.textContent = 'Cohort Comparison';
        subtitleEl.textContent = 'Compare conversion funnels across two customized traffic segments side-by-side.';
        renderComparisonTab();
    } else if (tabName === 'insights') {
        titleEl.textContent = 'Deep Insights & Analytics';
        subtitleEl.textContent = 'Automated bottleneck alerts and suggested conversion optimization roadmaps.';
        renderInsightsTab();
    } else if (tabName === 'relations') {
        titleEl.textContent = 'Relations Editor';
        subtitleEl.textContent = 'Interactive UML class diagram designer to configure and view system architecture.';
        setTimeout(() => {
            renderNodes();
            updateCanvasTransform();
        }, 50);
    } else if (tabName === 'docs') {
        titleEl.textContent = 'Project Info & Documentation';
        subtitleEl.textContent = 'Project objective, domain schemas, data cleaning, and sessionization details.';
    }
}

// Load Dataset
function loadDataset() {
    const statusDot = document.getElementById('data-status-dot');
    const statusText = document.getElementById('data-status-text');
    
    if (statusDot) statusDot.className = 'dataset-dot loading';
    if (statusText) statusText.textContent = 'Loading CSV dataset...';
    
    Papa.parse('funnel_analysis_data.csv', {
        download: true,
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: function(results) {
            rawData = results.data;
            processData();
            populateFilterOptions();
            
            if (statusDot) statusDot.className = 'dataset-dot';
            if (statusText) statusText.textContent = `Dataset loaded: ${sessions.length.toLocaleString()} sessions`;
            
            // Render active tab
            switchTab(activeTab);
        },
        error: function(err) {
            console.error('Error loading dataset:', err);
            if (statusDot) {
                statusDot.className = 'dataset-dot';
                statusDot.style.backgroundColor = 'var(--danger)';
            }
            if (statusText) statusText.textContent = 'Failed to load dataset!';
        }
    });
}

/**
 * Reconstruct Sessions:
 * Group rows by Session_ID.
 * Assign segment variables (Device, Region, Channel, Product_Category)
 * based on the FIRST stage in their journey ('Browse' event properties).
 * This ensures that a single session's attributes are consistent across stages.
 */
function processData() {
    // Data Cleaning & Standardization:
    // Remove events with missing User_IDs, convert Timestamps, sort events
    const cleanData = rawData.filter(row => {
        return row.User_ID && row.Event && row.Timestamp;
    });

    // Group events by User_ID
    const userEvents = {};
    cleanData.forEach(row => {
        if (!userEvents[row.User_ID]) {
            userEvents[row.User_ID] = [];
        }
        // Standardize event names to match the 4 steps
        let eventName = row.Event;
        if (eventName === 'addtocart' || eventName === 'AddToCart') eventName = 'Add to Cart';
        if (eventName === 'checkout' || eventName === 'CheckoutStart') eventName = 'Checkout';
        if (eventName === 'purchase' || eventName === 'PurchaseComplete') eventName = 'Purchase';
        
        userEvents[row.User_ID].push({
            ...row,
            Event: eventName
        });
    });

    const sessionList = [];
    const sessionInactivityLimitMs = 30 * 60 * 1000; // 30 minutes inactivity rule

    Object.keys(userEvents).forEach(userId => {
        const events = userEvents[userId];
        // Sort events chronologically by timestamp
        events.sort((a, b) => new Date(a.Timestamp) - new Date(b.Timestamp));

        let currentSessionEvents = [];
        let currentSessionId = "";
        let prevTime = null;

        events.forEach(event => {
            const eventTime = new Date(event.Timestamp);
            if (prevTime && (eventTime - prevTime > sessionInactivityLimitMs)) {
                // Save the current session
                saveSession(userId, currentSessionId, currentSessionEvents, sessionList);
                // Start a new session
                currentSessionEvents = [];
                currentSessionId = "";
            }

            if (currentSessionEvents.length === 0) {
                // If the raw data has a session ID, use it, else generate one
                currentSessionId = event.Session_ID || `SES_${userId}_${eventTime.getTime()}`;
            }

            currentSessionEvents.push(event);
            prevTime = eventTime;
        });

        if (currentSessionEvents.length > 0) {
            saveSession(userId, currentSessionId, currentSessionEvents, sessionList);
        }
    });

    sessions = sessionList;
    // Sort all sessions by date/time ascending
    sessions.sort((a, b) => new Date(a.Timestamp) - new Date(b.Timestamp));
}

function saveSession(userId, sessionId, events, sessionList) {
    events.sort((a, b) => new Date(a.Timestamp) - new Date(b.Timestamp));
    
    // Find initial 'Browse' event or use the first event for session metadata
    const browseEvent = events.find(e => e.Event === 'Browse') || events[0];
    
    // Calculate duration in seconds
    let duration = 0;
    if (events.length > 1) {
        const start = new Date(events[0].Timestamp);
        const end = new Date(events[events.length - 1].Timestamp);
        duration = Math.round((end - start) / 1000);
    }

    sessionList.push({
        Session_ID: sessionId,
        User_ID: userId,
        Timestamp: browseEvent.Timestamp,
        DateStr: browseEvent.Timestamp.split(' ')[0], // YYYY-MM-DD
        Device: browseEvent.Device,
        Region: browseEvent.Region,
        Channel: browseEvent.Channel,
        Product_Category: browseEvent.Product_Category,
        Events: events, // Retain the raw event array
        Duration: duration
    });
}

function populateFilterOptions() {
    const fields = {
        Device: ['filter-device', 'compare-a-device', 'compare-b-device'],
        Region: ['filter-region', 'compare-a-region', 'compare-b-region'],
        Channel: ['filter-channel', 'compare-a-channel', 'compare-b-channel'],
        Product_Category: ['filter-category', 'compare-a-category', 'compare-b-category']
    };

    Object.keys(fields).forEach(key => {
        const uniqueValues = new Set();
        sessions.forEach(s => {
            if (s[key]) uniqueValues.add(s[key]);
        });
        const sortedValues = Array.from(uniqueValues).sort();

        fields[key].forEach(elementId => {
            const selectEl = document.getElementById(elementId);
            if (!selectEl) return;

            const currentValue = selectEl.value;
            const displayKeyName = key === 'Product_Category' ? 'Category' : key;
            
            selectEl.innerHTML = `<option value="All">All ${displayKeyName}s</option>`;
            sortedValues.forEach(val => {
                selectEl.innerHTML += `<option value="${val}">${val}</option>`;
            });

            if (uniqueValues.has(currentValue)) {
                selectEl.value = currentValue;
            } else {
                if (elementId === 'compare-b-device' && uniqueValues.has('Mobile')) {
                    selectEl.value = 'Mobile';
                } else {
                    selectEl.value = 'All';
                }
            }
        });
    });
}

function resetFiltersToAll() {
    const filterSelectors = ['device', 'region', 'channel', 'category'];
    filterSelectors.forEach(type => {
        const selectEl = document.getElementById(`filter-${type}`);
        if (selectEl) selectEl.value = 'All';
        const aEl = document.getElementById(`compare-a-${type}`);
        if (aEl) aEl.value = 'All';
        
        const bEl = document.getElementById(`compare-b-${type}`);
        if (bEl) {
            if (type === 'device') {
                const options = Array.from(bEl.options).map(o => o.value);
                bEl.value = options.includes('Mobile') ? 'Mobile' : 'All';
            } else {
                bEl.value = 'All';
            }
        }
    });

    Object.keys(dashboardFilters).forEach(key => dashboardFilters[key] = 'All');
    Object.keys(cohortAFilters).forEach(key => cohortAFilters[key] = 'All');
    Object.keys(cohortBFilters).forEach(key => {
        if (key === 'Device') {
            const bEl = document.getElementById('compare-b-device');
            cohortBFilters[key] = bEl ? bEl.value : 'All';
        } else {
            cohortBFilters[key] = 'All';
        }
    });
}

function getSessionStagesCompleted(session) {
    const progressionMode = document.getElementById('global-funnel-progression')?.value || 'ordered';
    const timeWindow = document.getElementById('global-conversion-window')?.value || 'unlimited';

    // Convert time window to milliseconds
    let windowMs = Infinity;
    if (timeWindow === '1hour') windowMs = 60 * 60 * 1000;
    else if (timeWindow === '24hours') windowMs = 24 * 60 * 60 * 1000;
    else if (timeWindow === '7days') windowMs = 7 * 24 * 60 * 60 * 1000;

    // First, find the first Browse event in the session events
    const browseEvent = session.Events.find(e => e.Event === 'Browse');
    if (!browseEvent) {
        return new Set();
    }

    const entryTime = new Date(browseEvent.Timestamp).getTime();
    const completed = new Set();
    completed.add('Browse');

    if (progressionMode === 'ordered') {
        // Ordered funnel: Browse -> Add to Cart -> Checkout -> Purchase
        let lastStepTime = entryTime;
        
        // Step 2: Add to Cart
        const cartEvents = session.Events.filter(e => e.Event === 'Add to Cart' && new Date(e.Timestamp).getTime() >= lastStepTime);
        if (cartEvents.length > 0) {
            const cartTime = new Date(cartEvents[0].Timestamp).getTime();
            if (cartTime - entryTime <= windowMs) {
                completed.add('Add to Cart');
                
                // Step 3: Checkout
                const checkoutEvents = session.Events.filter(e => e.Event === 'Checkout' && new Date(e.Timestamp).getTime() >= cartTime);
                if (checkoutEvents.length > 0) {
                    const checkoutTime = new Date(checkoutEvents[0].Timestamp).getTime();
                    if (checkoutTime - entryTime <= windowMs) {
                        completed.add('Checkout');
                        
                        // Step 4: Purchase
                        const purchaseEvents = session.Events.filter(e => e.Event === 'Purchase' && new Date(e.Timestamp).getTime() >= checkoutTime);
                        if (purchaseEvents.length > 0) {
                            const purchaseTime = new Date(purchaseEvents[0].Timestamp).getTime();
                            if (purchaseTime - entryTime <= windowMs) {
                                completed.add('Purchase');
                            }
                        }
                    }
                }
            }
        }
    } else {
        // Unordered funnel: User completes the events in any sequence, but must be within the window of Browse
        session.Events.forEach(e => {
            if (e.Event === 'Browse') return;
            const eventTime = new Date(e.Timestamp).getTime();
            if (eventTime >= entryTime && eventTime - entryTime <= windowMs) {
                completed.add(e.Event);
            }
        });
    }

    return completed;
}

// Filter utility
function getFilteredSessions(filterSet) {
    return sessions.filter(session => {
        if (filterSet.Device !== 'All' && session.Device !== filterSet.Device) return false;
        if (filterSet.Region !== 'All' && session.Region !== filterSet.Region) return false;
        if (filterSet.Channel !== 'All' && session.Channel !== filterSet.Channel) return false;
        if (filterSet.Product_Category !== 'All' && session.Product_Category !== filterSet.Product_Category) return false;
        return true;
    });
}

// Calculate funnel numbers for a given list of sessions
function calculateFunnel(filteredList) {
    const counts = { 'Browse': 0, 'Add to Cart': 0, 'Checkout': 0, 'Purchase': 0 };
    let totalRevenue = 0;
    
    const purchaseTimes = [];
    const browseToCartTimes = [];
    const cartToCheckoutTimes = [];
    const checkoutToPurchaseTimes = [];

    filteredList.forEach(session => {
        const completedStages = getSessionStagesCompleted(session);
        funnelStages.forEach(stage => {
            if (completedStages.has(stage)) {
                counts[stage]++;
            }
        });

        // Revenue is only added if 'Purchase' was completed within the window and order rules
        if (completedStages.has('Purchase')) {
            const purchaseEvent = session.Events.find(e => e.Event === 'Purchase');
            totalRevenue += purchaseEvent ? (purchaseEvent.Revenue || 0) : 0;
            
            const browseEvent = session.Events.find(e => e.Event === 'Browse');
            if (browseEvent && purchaseEvent) {
                const browseTime = new Date(browseEvent.Timestamp).getTime();
                const purchaseTime = new Date(purchaseEvent.Timestamp).getTime();
                purchaseTimes.push((purchaseTime - browseTime) / 1000); // seconds
            }
        }

        // Gather intermediate transition durations for median calculation
        if (completedStages.has('Browse') && completedStages.has('Add to Cart')) {
            const browseEvent = session.Events.find(e => e.Event === 'Browse');
            const cartEvent = session.Events.find(e => e.Event === 'Add to Cart');
            if (browseEvent && cartEvent) {
                browseToCartTimes.push((new Date(cartEvent.Timestamp) - new Date(browseEvent.Timestamp)) / 1000);
            }
        }
        if (completedStages.has('Add to Cart') && completedStages.has('Checkout')) {
            const cartEvent = session.Events.find(e => e.Event === 'Add to Cart');
            const checkoutEvent = session.Events.find(e => e.Event === 'Checkout');
            if (cartEvent && checkoutEvent) {
                cartToCheckoutTimes.push((new Date(checkoutEvent.Timestamp) - new Date(cartEvent.Timestamp)) / 1000);
            }
        }
        if (completedStages.has('Checkout') && completedStages.has('Purchase')) {
            const checkoutEvent = session.Events.find(e => e.Event === 'Checkout');
            const purchaseEvent = session.Events.find(e => e.Event === 'Purchase');
            if (checkoutEvent && purchaseEvent) {
                checkoutToPurchaseTimes.push((new Date(purchaseEvent.Timestamp) - new Date(checkoutEvent.Timestamp)) / 1000);
            }
        }
    });

    return {
        counts,
        totalRevenue,
        visitors: counts['Browse'],
        conversions: counts['Purchase'],
        purchaseTimes,
        browseToCartTimes,
        cartToCheckoutTimes,
        checkoutToPurchaseTimes
    };
}

// Render Tab 1: Overview
function renderOverviewTab() {
    const filtered = getFilteredSessions(dashboardFilters);
    const funnel = calculateFunnel(filtered);
    
    // 1. Render Metrics Row
    const visitors = funnel.visitors;
    const conversions = funnel.conversions;
    const cr = visitors > 0 ? (conversions / visitors * 100).toFixed(2) : '0.00';
    const revenue = funnel.totalRevenue;
    const aov = conversions > 0 ? (revenue / conversions).toFixed(2) : '0.00';
    const bounceRate = visitors > 0 ? (((visitors - funnel.counts['Add to Cart']) / visitors) * 100).toFixed(1) : '0.0';
    
    document.getElementById('metric-visitors').textContent = visitors.toLocaleString();
    document.getElementById('metric-conversion').textContent = `${cr}%`;
    document.getElementById('metric-revenue').textContent = `$${revenue.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
    document.getElementById('metric-aov').textContent = `AOV: $${aov}`;
    document.getElementById('metric-bounce').textContent = `${bounceRate}%`;
    
    // 2. Render Funnel Diagram
    renderFunnelVisual(funnel.counts, 'funnel-visualization-container');
    
    // 2b. Render Transition Speeds
    renderSpeeds(funnel);
    
    // 3. Render Distribution & Trend Charts
    updateDistributionChart();
    updateTrendChart();
    
    // 4. Render Table
    renderCategoryTable(filtered);
}

function renderSpeeds(funnel) {
    const avgTimeEl = document.getElementById('metric-avg-time');
    const browseCartEl = document.getElementById('metric-median-browse-cart');
    const cartCheckoutEl = document.getElementById('metric-median-cart-checkout');
    const checkoutPurchaseEl = document.getElementById('metric-median-checkout-purchase');

    if (!avgTimeEl) return;

    avgTimeEl.textContent = funnel.purchaseTimes && funnel.purchaseTimes.length > 0 ? formatDuration(median(funnel.purchaseTimes)) : '-';
    browseCartEl.textContent = funnel.browseToCartTimes && funnel.browseToCartTimes.length > 0 ? formatDuration(median(funnel.browseToCartTimes)) : '-';
    cartCheckoutEl.textContent = funnel.cartToCheckoutTimes && funnel.cartToCheckoutTimes.length > 0 ? formatDuration(median(funnel.cartToCheckoutTimes)) : '-';
    checkoutPurchaseEl.textContent = funnel.checkoutToPurchaseTimes && funnel.checkoutToPurchaseTimes.length > 0 ? formatDuration(median(funnel.checkoutToPurchaseTimes)) : '-';
}

function median(values) {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const half = Math.floor(sorted.length / 2);
    if (sorted.length % 2 !== 0) {
        return sorted[half];
    }
    return (sorted[half - 1] + sorted[half]) / 2.0;
}

function formatDuration(seconds) {
    if (isNaN(seconds) || seconds === null) return '-';
    if (seconds < 60) {
        return `${Math.round(seconds)}s`;
    }
    const minutes = seconds / 60;
    if (minutes < 60) {
        const secs = Math.round(seconds % 60);
        return `${Math.floor(minutes)}m ${secs}s`;
    }
    const hours = minutes / 60;
    if (hours < 24) {
        const mins = Math.round(minutes % 60);
        return `${Math.floor(hours)}h ${mins}m`;
    }
    const days = hours / 24;
    const hrs = Math.round(hours % 24);
    return `${Math.floor(days)}d ${hrs}h`;
}

function exportFunnelCsv() {
    const filtered = getFilteredSessions(dashboardFilters);
    const funnel = calculateFunnel(filtered);
    
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Step,Users,Step Conversion Rate (%),Overall Conversion Rate (%),Drop-off Count,Drop-off Rate (%)\n";
    
    const baseCount = funnel.counts['Browse'] || 0;
    funnelStages.forEach((stage, idx) => {
        const count = funnel.counts[stage] || 0;
        const pctOfFirst = baseCount > 0 ? ((count / baseCount) * 100).toFixed(2) : '0.00';
        
        let pctOfPrev = '100.00';
        let dropoffCount = 0;
        let dropoffPct = '0.00';
        
        if (idx > 0) {
            const prevCount = funnel.counts[funnelStages[idx - 1]] || 0;
            pctOfPrev = prevCount > 0 ? ((count / prevCount) * 100).toFixed(2) : '0.00';
            dropoffCount = prevCount - count;
            dropoffPct = prevCount > 0 ? ((dropoffCount / prevCount) * 100).toFixed(2) : '0.00';
        }
        
        csvContent += `"${stage}",${count},${pctOfPrev},${pctOfFirst},${dropoffCount},${dropoffPct}\n`;
    });
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `funnel_metrics_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Render Funnel Graphics dynamically
function renderFunnelVisual(counts, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    container.innerHTML = '';
    
    const baseCount = counts[funnelStages[0]] || 0;
    
    funnelStages.forEach((stage, idx) => {
        const count = counts[stage] || 0;
        const pctOfFirst = baseCount > 0 ? ((count / baseCount) * 100).toFixed(1) : '0.0';
        
        let pctOfPrev = '100.0';
        if (idx > 0) {
            const prevCount = counts[funnelStages[idx - 1]] || 0;
            pctOfPrev = prevCount > 0 ? ((count / prevCount) * 100).toFixed(1) : '0.0';
        }
        
        // Step wrapper
        const stepWrapper = document.createElement('div');
        stepWrapper.className = 'funnel-step-wrapper';
        
        // Funnel Step Row
        const step = document.createElement('div');
        step.className = 'funnel-step';
        
        // Column 1: Stage Info
        const info = document.createElement('div');
        info.className = 'funnel-step-info';
        info.innerHTML = `
            <div class="funnel-step-name">
                <span class="funnel-step-badge">${idx + 1}</span>
                <span>${stage}</span>
            </div>
            <div class="funnel-step-count">${count.toLocaleString()} sessions</div>
        `;
        
        // Column 2: Progress Bar
        const barContainer = document.createElement('div');
        barContainer.className = 'funnel-step-bar-container';
        const bar = document.createElement('div');
        bar.className = 'funnel-step-bar';
        barContainer.appendChild(bar);
        
        // Column 3: Conversion Metric
        const conv = document.createElement('div');
        conv.className = 'funnel-step-conversion';
        conv.innerHTML = `
            <span>${pctOfFirst}%</span>
            <span class="funnel-step-conversion-rel">${idx > 0 ? `${pctOfPrev}% step conversion` : 'entry rate'}</span>
        `;
        
        step.appendChild(info);
        step.appendChild(barContainer);
        step.appendChild(conv);
        stepWrapper.appendChild(step);
        
        // Add connector drop-off indicators between steps
        if (idx < funnelStages.length - 1) {
            const nextCount = counts[funnelStages[idx + 1]] || 0;
            const dropoffCount = count - nextCount;
            const dropoffPct = count > 0 ? ((dropoffCount / count) * 100).toFixed(1) : '0.0';
            
            const connector = document.createElement('div');
            connector.className = 'funnel-connector';
            connector.innerHTML = `
                <div class="funnel-connector-line"></div>
                <div class="funnel-connector-badge">
                    <i data-lucide="user-minus" style="width:12px; height:12px;"></i>
                    <span>${dropoffPct}% Drop-off (${dropoffCount.toLocaleString()} users)</span>
                </div>
            `;
            stepWrapper.appendChild(connector);
        }
        
        container.appendChild(stepWrapper);
        
        // Animate the bar width shortly after rendering
        setTimeout(() => {
            bar.style.width = `${pctOfFirst}%`;
        }, 50);
    });
    
    if (window.lucide) lucide.createIcons();
}

// Update Distribution Chart
function updateDistributionChart() {
    const ctx = document.getElementById('distribution-chart');
    if (!ctx) return;
    
    const key = document.getElementById('distribution-type').value; // Device, Channel, or Region
    const filtered = getFilteredSessions(dashboardFilters);
    
    // Aggregate counts
    const distribution = {};
    filtered.forEach(session => {
        const val = session[key] || 'Unknown';
        distribution[val] = (distribution[val] || 0) + 1;
    });
    
    const labels = Object.keys(distribution);
    const data = Object.values(distribution);
    
    // Destroy existing chart if it exists
    if (distributionChart) {
        distributionChart.destroy();
    }
    
    const isDark = activeTheme === 'dark';
    const textCol = isDark ? '#94a3b8' : '#475569';
    const borderCol = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)';
    
    // Chart Color Schemes
    const backgroundColors = [
        'rgba(99, 102, 241, 0.75)',  // Indigo
        'rgba(6, 182, 212, 0.75)',   // Cyan
        'rgba(16, 185, 129, 0.75)',  // Emerald
        'rgba(245, 158, 11, 0.75)',  // Amber
        'rgba(239, 68, 68, 0.75)'    // Rose
    ];
    
    const borderColors = [
        '#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ef4444'
    ];
    
    distributionChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: backgroundColors.slice(0, labels.length),
                borderColor: borderColors.slice(0, labels.length),
                borderWidth: 1.5,
                hoverOffset: 12
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: textCol,
                        font: {
                            family: 'Inter',
                            size: 11
                        },
                        padding: 15
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const val = context.raw;
                            const total = data.reduce((a, b) => a + b, 0);
                            const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0';
                            return ` ${context.label}: ${val.toLocaleString()} (${pct}%)`;
                        }
                    }
                }
            },
            cutout: '68%'
        }
    });
}

// Update Trend Chart
function updateTrendChart() {
    const ctx = document.getElementById('trend-chart');
    if (!ctx) return;
    
    const metric = document.getElementById('trend-metric').value; // Conversions, Revenue, or Visitors
    const filtered = getFilteredSessions(dashboardFilters);
    
    // Group sessions by day
    const dailyData = {};
    filtered.forEach(session => {
        const date = session.DateStr;
        if (!dailyData[date]) {
            dailyData[date] = { visitors: 0, conversions: 0, revenue: 0 };
        }
        dailyData[date].visitors++;
        const completed = getSessionStagesCompleted(session);
        if (completed.has('Purchase')) {
            dailyData[date].conversions++;
            const purchaseEvent = session.Events.find(e => e.Event === 'Purchase');
            dailyData[date].revenue += purchaseEvent ? (purchaseEvent.Revenue || 0) : 0;
        }
    });
    
    // Sort dates
    const dates = Object.keys(dailyData).sort();
    
    const chartLabels = [];
    const chartValues = [];
    
    dates.forEach(date => {
        // Format label nicely: e.g. "May 15"
        const formattedDate = new Date(date + 'T00:00:00').toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
        chartLabels.push(formattedDate);
        
        const day = dailyData[date];
        if (metric === 'Conversions') {
            const cr = day.visitors > 0 ? (day.conversions / day.visitors * 100) : 0;
            chartValues.push(parseFloat(cr.toFixed(2)));
        } else if (metric === 'Revenue') {
            chartValues.push(parseFloat(day.revenue.toFixed(2)));
        } else {
            chartValues.push(day.visitors);
        }
    });
    
    // Destroy existing chart if it exists
    if (trendChart) {
        trendChart.destroy();
    }
    
    const isDark = activeTheme === 'dark';
    const textCol = isDark ? '#94a3b8' : '#475569';
    const gridCol = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';
    
    // Color configs based on selected metric
    let lineLabel = 'Conversion Rate (%)';
    let lineColor = '#10b981'; // Emerald
    let fillGradient = 'rgba(16, 185, 129, 0.1)';
    let prefix = '';
    let suffix = '%';
    
    if (metric === 'Revenue') {
        lineLabel = 'Daily Revenue ($)';
        lineColor = '#6366f1'; // Indigo
        fillGradient = 'rgba(99, 102, 241, 0.1)';
        prefix = '$';
        suffix = '';
    } else if (metric === 'Visitors') {
        lineLabel = 'Daily Visitors';
        lineColor = '#06b6d4'; // Cyan
        fillGradient = 'rgba(6, 182, 212, 0.1)';
        prefix = '';
        suffix = '';
    }
    
    trendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: chartLabels,
            datasets: [{
                label: lineLabel,
                data: chartValues,
                borderColor: lineColor,
                backgroundColor: fillGradient,
                borderWidth: 2.5,
                fill: true,
                tension: 0.35,
                pointRadius: 3,
                pointHoverRadius: 6,
                pointBackgroundColor: lineColor,
                pointBorderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return ` ${lineLabel}: ${prefix}${context.raw.toLocaleString()}${suffix}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        color: textCol,
                        maxTicksLimit: 8,
                        font: {
                            family: 'Inter',
                            size: 10
                        }
                    }
                },
                y: {
                    grid: {
                        color: gridCol
                    },
                    ticks: {
                        color: textCol,
                        font: {
                            family: 'Inter',
                            size: 10
                        },
                        callback: function(value) {
                            return prefix + value.toLocaleString() + suffix;
                        }
                    }
                }
            }
        }
    });
}

// Render Product Category Table
function renderCategoryTable(filteredList) {
    const tbody = document.querySelector('#category-table tbody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    // Group by category
    const catData = {};
    filteredList.forEach(session => {
        const cat = session.Product_Category || 'Unknown';
        if (!catData[cat]) {
            catData[cat] = { browsers: 0, buyers: 0, revenue: 0 };
        }
        catData[cat].browsers++;
        const completed = getSessionStagesCompleted(session);
        if (completed.has('Purchase')) {
            catData[cat].buyers++;
            const purchaseEvent = session.Events.find(e => e.Event === 'Purchase');
            catData[cat].revenue += purchaseEvent ? (purchaseEvent.Revenue || 0) : 0;
        }
    });
    
    const categories = Object.keys(catData).sort((a, b) => catData[b].revenue - catData[a].revenue);
    
    categories.forEach(cat => {
        const data = catData[cat];
        const cr = data.browsers > 0 ? (data.buyers / data.browsers * 100).toFixed(2) : '0.00';
        
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${cat}</strong></td>
            <td class="text-right">${data.browsers.toLocaleString()}</td>
            <td class="text-right">${data.buyers.toLocaleString()}</td>
            <td class="text-right"><strong style="color: var(--success);">${cr}%</strong></td>
            <td class="text-right"><strong>$${data.revenue.toLocaleString(undefined, {maximumFractionDigits: 0})}</strong></td>
        `;
        tbody.appendChild(row);
    });
}

// Render Tab 2: Cohort Comparison
function renderComparisonTab() {
    const cohortASessions = getFilteredSessions(cohortAFilters);
    const cohortBSessions = getFilteredSessions(cohortBFilters);
    
    const cohortAFunnel = calculateFunnel(cohortASessions);
    const cohortBFunnel = calculateFunnel(cohortBSessions);
    
    // 1. Render visual funnels side-by-side
    renderFunnelVisual(cohortAFunnel.counts, 'cohort-a-funnel');
    renderFunnelVisual(cohortBFunnel.counts, 'cohort-b-funnel');
    
    // 2. Render comparison grid table
    renderComparisonTable(cohortAFunnel, cohortBFunnel);
}

function renderComparisonTable(funnelA, funnelB) {
    const tbody = document.querySelector('#cohort-comparison-table tbody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    const baseA = funnelA.counts['Browse'] || 0;
    const baseB = funnelB.counts['Browse'] || 0;
    
    funnelStages.forEach((stage, idx) => {
        const countA = funnelA.counts[stage] || 0;
        const countB = funnelB.counts[stage] || 0;
        
        const pctA = baseA > 0 ? (countA / baseA * 100) : 0;
        const pctB = baseB > 0 ? (countB / baseB * 100) : 0;
        
        const delta = pctB - pctA;
        let deltaBadgeClass = 'neutral';
        let deltaSign = '';
        if (delta > 0.05) {
            deltaBadgeClass = 'positive';
            deltaSign = '+';
        } else if (delta < -0.05) {
            deltaBadgeClass = 'negative';
        }
        
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${stage}</strong></td>
            <td class="text-right">${countA.toLocaleString()}</td>
            <td class="text-right">${pctA.toFixed(1)}%</td>
            <td class="text-right">${countB.toLocaleString()}</td>
            <td class="text-right">${pctB.toFixed(1)}%</td>
            <td class="text-right">
                <span class="delta-badge ${deltaBadgeClass}">${deltaSign}${delta.toFixed(2)}%</span>
            </td>
        `;
        tbody.appendChild(row);
    });
}

// Render Tab 3: Automated Insights
function renderInsightsTab() {
    const container = document.getElementById('insights-container');
    if (!container) return;
    
    container.innerHTML = '';
    
    // Calculate global stats for insights
    const funnel = calculateFunnel(sessions);
    const totalUsers = funnel.visitors;
    
    const browseCount = funnel.counts['Browse'] || 0;
    const cartCount = funnel.counts['Add to Cart'] || 0;
    const checkoutCount = funnel.counts['Checkout'] || 0;
    const purchaseCount = funnel.counts['Purchase'] || 0;
    
    // Calculate stage drop-off rates
    const browseToCartDrop = browseCount > 0 ? ((browseCount - cartCount) / browseCount * 100) : 0;
    const cartToCheckoutDrop = cartCount > 0 ? ((cartCount - checkoutCount) / cartCount * 100) : 0;
    const checkoutToPurchaseDrop = checkoutCount > 0 ? ((checkoutCount - purchaseCount) / checkoutCount * 100) : 0;
    
    // INSIGHT 1: Primary Leakage Identification
    let primaryStage = '';
    let primaryDrop = 0;
    let recommendation = '';
    let targetProblem = '';
    
    if (checkoutToPurchaseDrop >= browseToCartDrop && checkoutToPurchaseDrop >= cartToCheckoutDrop) {
        primaryStage = 'Checkout &rarr; Purchase';
        primaryDrop = checkoutToPurchaseDrop;
        targetProblem = 'payment barrier or checkout friction';
        recommendation = 'Investigate checkout page optimization. Implementing trust seals, simplified payment forms, guest checkout, or alternate payment methods (Apple Pay, PayPal) could recover lost high-intent buyers.';
    } else if (cartToCheckoutDrop >= browseToCartDrop) {
        primaryStage = 'Add to Cart &rarr; Checkout';
        primaryDrop = cartToCheckoutDrop;
        targetProblem = 'cart friction or unexpected costs';
        recommendation = 'Streamline transition from Cart to Checkout. Try displaying shipping fees upfront (to prevent sticker shock) or integrating a mini-cart overlay with an instant checkout path.';
    } else {
        primaryStage = 'Browse &rarr; Add to Cart';
        primaryDrop = browseToCartDrop;
        targetProblem = 'low user interest or friction browsing';
        recommendation = 'Improve initial product discovery. Optimize home and catalog page layout, implement responsive product search filters, and showcase personalized product recommendations to boost initial cart additions.';
    }
    
    const leakCard = document.createElement('div');
    leakCard.className = 'insight-card leak';
    leakCard.innerHTML = `
        <div class="insight-icon"><i data-lucide="alert-triangle"></i></div>
        <div class="insight-content">
            <h5>Critical Funnel Leak: ${primaryStage}</h5>
            <p>Our algorithm detected that the stage transition with the absolute highest drop-off rate is <strong>${primaryStage}</strong>, losing <strong>${primaryDrop.toFixed(1)}%</strong> of active visitors. This represents a significant <strong>${targetProblem}</strong>.</p>
            <p style="margin-top: 0.5rem; font-weight: 500; color: var(--text-primary);">Recommendation: ${recommendation}</p>
        </div>
    `;
    container.appendChild(leakCard);
    
    // INSIGHT 2: Device Breakdown Optimization
    // Group by device to see which has the worst Conversion Rate
    const deviceStats = {};
    sessions.forEach(s => {
        if (!deviceStats[s.Device]) {
            deviceStats[s.Device] = { browse: 0, purchase: 0 };
        }
        deviceStats[s.Device].browse++;
        const completed = getSessionStagesCompleted(s);
        if (completed.has('Purchase')) {
            deviceStats[s.Device].purchase++;
        }
    });
    
    let worstDevice = '';
    let worstDeviceCR = 100;
    let bestDevice = '';
    let bestDeviceCR = 0;
    
    Object.keys(deviceStats).forEach(device => {
        const stats = deviceStats[device];
        const cr = stats.browse > 0 ? (stats.purchase / stats.browse * 100) : 0;
        if (cr < worstDeviceCR) {
            worstDevice = device;
            worstDeviceCR = cr;
        }
        if (cr > bestDeviceCR) {
            bestDevice = device;
            bestDeviceCR = cr;
        }
    });
    
    const deviceCard = document.createElement('div');
    deviceCard.className = 'insight-card opportunity';
    deviceCard.innerHTML = `
        <div class="insight-icon"><i data-lucide="smartphone"></i></div>
        <div class="insight-content">
            <h5>Device Experience Gap: ${worstDevice} Optimization</h5>
            <p><strong>${worstDevice}</strong> traffic records the lowest conversion rate at <strong>${worstDeviceCR.toFixed(2)}%</strong> (compared to <strong>${bestDevice}</strong> leading at <strong>${bestDeviceCR.toFixed(2)}%</strong>).</p>
            <p style="margin-top: 0.5rem; font-weight: 500; color: var(--text-primary);">Opportunity: Matching the mobile conversion experience closer to desktop standards could boost site-wide revenue by up to 25%. Tailor mobile responsive sizing, shorten forms, and ensure buttons are thumb-friendly.</p>
        </div>
    `;
    container.appendChild(deviceCard);
    
    // INSIGHT 3: Top Channel Traffic Opportunity
    // Find the highest conversion channel
    const channelStats = {};
    sessions.forEach(s => {
        if (!channelStats[s.Channel]) {
            channelStats[s.Channel] = { browse: 0, purchase: 0, revenue: 0 };
        }
        channelStats[s.Channel].browse++;
        const completed = getSessionStagesCompleted(s);
        if (completed.has('Purchase')) {
            channelStats[s.Channel].purchase++;
            const purchaseEvent = s.Events.find(e => e.Event === 'Purchase');
            channelStats[s.Channel].revenue += purchaseEvent ? (purchaseEvent.Revenue || 0) : 0;
        }
    });
    
    let bestChannel = '';
    let bestChannelCR = 0;
    let bestChannelAOV = 0;
    
    Object.keys(channelStats).forEach(chan => {
        const stats = channelStats[chan];
        const cr = stats.browse > 0 ? (stats.purchase / stats.browse * 100) : 0;
        const aov = stats.purchase > 0 ? (stats.revenue / stats.purchase) : 0;
        if (cr > bestChannelCR) {
            bestChannel = chan;
            bestChannelCR = cr;
            bestChannelAOV = aov;
        }
    });
    
    const channelCard = document.createElement('div');
    channelCard.className = 'insight-card opportunity';
    channelCard.innerHTML = `
        <div class="insight-icon"><i data-lucide="trending-up"></i></div>
        <div class="insight-content">
            <h5>High-Value Cohort: Invest in ${bestChannel}</h5>
            <p>Traffic arriving from <strong>${bestChannel}</strong> exhibits your peak funnel conversion rate at <strong>${bestChannelCR.toFixed(2)}%</strong> with a premium average order value of <strong>$${bestChannelAOV.toFixed(2)}</strong>.</p>
            <p style="margin-top: 0.5rem; font-weight: 500; color: var(--text-primary);">Recommendation: Scale marketing budgets on ${bestChannel} acquisition campaigns. Reallocate resources from underperforming social/organic channels to capture more of this high-intent traffic.</p>
        </div>
    `;
    container.appendChild(channelCard);
    
    if (window.lucide) lucide.createIcons();
}

// ==========================================================================
// Relations UML Class Diagram Editor Engine
// ==========================================================================

// UML Editor State
let umlNodes = [];
let umlRelations = [];
let umlZoom = 1;
let umlPanX = 0;
let umlPanY = 0;
let selectedNodeId = null;
let isPanning = false;
let panStart = { x: 0, y: 0 };
let activeDragNodeId = null;

function getDefaultUmlData() {
    return {
        nodes: [
            {
                id: 'RawEvent',
                name: 'RawEvent',
                type: 'model',
                x: 80,
                y: 80,
                attributes: [
                    'event_id: String',
                    'user_id: String',
                    'session_id: String',
                    'event_name: String',
                    'timestamp: String',
                    'device: String',
                    'region: String',
                    'channel: String',
                    'product_category: String',
                    'revenue: Number'
                ],
                methods: [
                    'validate()',
                    'normalize()'
                ]
            },
            {
                id: 'Session',
                name: 'Session',
                type: 'model',
                x: 80,
                y: 400,
                attributes: [
                    'session_id: String',
                    'user_id: String',
                    'start_time: String',
                    'end_time: String',
                    'events: Array<RawEvent>',
                    'duration: Number'
                ],
                methods: [
                    'addEvent()',
                    'calculateDuration()',
                    'getOrderedEvents()'
                ]
            },
            {
                id: 'SessionBuilder',
                name: 'SessionBuilder',
                type: 'controller',
                x: 350,
                y: 80,
                attributes: [
                    'inactivity_limit: Number',
                    'events: Array<RawEvent>'
                ],
                methods: [
                    'sessionize()',
                    'cleanData()',
                    'removeDuplicates()'
                ]
            },
            {
                id: 'FunnelStep',
                name: 'FunnelStep',
                type: 'model',
                x: 350,
                y: 400,
                attributes: [
                    'step_id: String',
                    'step_name: String',
                    'event_name: String',
                    'order: Number'
                ],
                methods: [
                    'matchesEvent()'
                ]
            },
            {
                id: 'FunnelAnalyzer',
                name: 'FunnelAnalyzer',
                type: 'controller',
                x: 650,
                y: 80,
                attributes: [
                    'sessions: Array<Session>',
                    'funnel_steps: Array<FunnelStep>',
                    'time_window: String',
                    'progression_mode: String'
                ],
                methods: [
                    'calculateStepCounts()',
                    'calculateConversionRates()',
                    'calculateDropOffRates()',
                    'analyzeUserJourney()'
                ]
            },
            {
                id: 'MetricsCalculator',
                name: 'MetricsCalculator',
                type: 'controller',
                x: 650,
                y: 400,
                attributes: [],
                methods: [
                    'getOverallConversionRate()',
                    'getStepConversionRate()',
                    'getDropOffRate()',
                    'getAverageTimeToConvert()',
                    'getMedianTimeBetweenSteps()'
                ]
            },
            {
                id: 'SegmentAnalyzer',
                name: 'SegmentAnalyzer',
                type: 'controller',
                x: 650,
                y: 720,
                attributes: [
                    'segment_field: String',
                    'segment_values: Array'
                ],
                methods: [
                    'compareByDevice()',
                    'compareByChannel()',
                    'compareByRegion()'
                ]
            },
            {
                id: 'DashboardRenderer',
                name: 'DashboardRenderer',
                type: 'view',
                x: 950,
                y: 80,
                attributes: [
                    'active_tab: String',
                    'charts: Array'
                ],
                methods: [
                    'renderFunnelChart()',
                    'renderDropOffChart()',
                    'renderTrendChart()',
                    'renderSegmentTable()'
                ]
            },
            {
                id: 'ReportExporter',
                name: 'ReportExporter',
                type: 'controller',
                x: 950,
                y: 400,
                attributes: [],
                methods: [
                    'exportCSV()',
                    'exportPDF()',
                    'exportJSON()'
                ]
            },
            {
                id: 'RelationsEditor',
                name: 'RelationsEditor',
                type: 'controller',
                x: 1250,
                y: 80,
                attributes: [
                    'nodes: Array',
                    'relations: Array',
                    'zoom: Number',
                    'pan: Object'
                ],
                methods: [
                    'addNode()',
                    'deleteNode()',
                    'addRelation()',
                    'deleteRelation()',
                    'zoomIn()',
                    'zoomOut()',
                    'fitToScreen()'
                ]
            },
            {
                id: 'MermaidExporter',
                name: 'MermaidExporter',
                type: 'controller',
                x: 1250,
                y: 400,
                attributes: [],
                methods: [
                    'generateClassDiagram()',
                    'generateFlowchart()',
                    'copyToClipboard()'
                ]
            }
        ],
        relations: [
            { id: 'rel1', fromId: 'Session', toId: 'RawEvent', type: 'Composition', label: 'composes' },
            { id: 'rel2', fromId: 'SessionBuilder', toId: 'RawEvent', type: 'Dependency', label: 'cleans' },
            { id: 'rel3', fromId: 'SessionBuilder', toId: 'Session', type: 'Association', label: 'instantiates' },
            { id: 'rel4', fromId: 'FunnelAnalyzer', toId: 'FunnelStep', type: 'Association', label: 'defines' },
            { id: 'rel5', fromId: 'FunnelAnalyzer', toId: 'Session', type: 'Dependency', label: 'reads' },
            { id: 'rel6', fromId: 'FunnelAnalyzer', toId: 'MetricsCalculator', type: 'Association', label: 'uses' },
            { id: 'rel7', fromId: 'FunnelAnalyzer', toId: 'SegmentAnalyzer', type: 'Association', label: 'analyzes' },
            { id: 'rel8', fromId: 'DashboardRenderer', toId: 'FunnelAnalyzer', type: 'Association', label: 'views' },
            { id: 'rel9', fromId: 'ReportExporter', toId: 'FunnelAnalyzer', type: 'Association', label: 'exports' },
            { id: 'rel10', fromId: 'RelationsEditor', toId: 'MermaidExporter', type: 'Association', label: 'codifies' }
        ]
    };
}

function saveUmlState() {
    const data = {
        nodes: umlNodes,
        relations: umlRelations,
        zoom: umlZoom,
        panX: umlPanX,
        panY: umlPanY
    };
    localStorage.setItem('funnel-uml-state', JSON.stringify(data));
}

function loadUmlState() {
    const saved = localStorage.getItem('funnel-uml-state');
    if (saved) {
        try {
            const data = JSON.parse(saved);
            umlNodes = data.nodes || [];
            umlRelations = data.relations || [];
            umlZoom = data.zoom || 1;
            umlPanX = data.panX || 0;
            umlPanY = data.panY || 0;
            return true;
        } catch (e) {
            console.error('Failed to parse saved UML state:', e);
        }
    }
    return false;
}

function initUmlCanvas() {
    const loaded = loadUmlState();
    if (!loaded || umlNodes.length === 0) {
        const defaults = getDefaultUmlData();
        umlNodes = defaults.nodes;
        umlRelations = defaults.relations;
        umlZoom = 1.0;
        umlPanX = 0;
        umlPanY = 0;
        saveUmlState();
    }
    
    renderNodes();
    updateRelationshipDropdowns();
    updateCanvasTransform();
}

function updateCanvasTransform() {
    const canvas = document.getElementById('relations-canvas');
    if (canvas) {
        canvas.style.transform = `translate(${umlPanX}px, ${umlPanY}px) scale(${umlZoom})`;
    }
    const zoomStatus = document.getElementById('zoom-status');
    if (zoomStatus) {
        zoomStatus.textContent = `Zoom: ${Math.round(umlZoom * 100)}% | Pan: ${Math.round(umlPanX)}, ${Math.round(umlPanY)}`;
    }
}

function getNodeBox(node) {
    const el = document.getElementById(`node-${node.id}`);
    const w = el ? el.offsetWidth : 210;
    const h = el ? el.offsetHeight : 200;
    return {
        x: node.x,
        y: node.y,
        w: w,
        h: h,
        cx: node.x + w / 2,
        cy: node.y + h / 2
    };
}

function getClosestPoints(boxA, boxB) {
    const pointsA = [
        { x: boxA.x + boxA.w / 2, y: boxA.y, dir: 'T' },
        { x: boxA.x + boxA.w / 2, y: boxA.y + boxA.h, dir: 'B' },
        { x: boxA.x, y: boxA.y + boxA.h / 2, dir: 'L' },
        { x: boxA.x + boxA.w, y: boxA.y + boxA.h / 2, dir: 'R' }
    ];
    
    const pointsB = [
        { x: boxB.x + boxB.w / 2, y: boxB.y, dir: 'T' },
        { x: boxB.x + boxB.w / 2, y: boxB.y + boxB.h, dir: 'B' },
        { x: boxB.x, y: boxB.y + boxB.h / 2, dir: 'L' },
        { x: boxB.x + boxB.w, y: boxB.y + boxB.h / 2, dir: 'R' }
    ];
    
    let minDist = Infinity;
    let bestA = pointsA[0];
    let bestB = pointsB[0];
    
    for (const pA of pointsA) {
        for (const pB of pointsB) {
            const dist = Math.hypot(pA.x - pB.x, pA.y - pB.y);
            if (dist < minDist) {
                minDist = dist;
                bestA = pA;
                bestB = pB;
            }
        }
    }
    
    return { pA: bestA, pB: bestB };
}

function getBezierControlPoints(p, dir, offset) {
    if (dir === 'T') return { x: p.x, y: p.y - offset };
    if (dir === 'B') return { x: p.x, y: p.y + offset };
    if (dir === 'L') return { x: p.x - offset, y: p.y };
    if (dir === 'R') return { x: p.x + offset, y: p.y };
    return { x: p.x, y: p.y };
}

function getBezierMidpoint(p1, cp1, cp2, p2) {
    const t = 0.5;
    const mt = 1 - t;
    const x = Math.pow(mt, 3) * p1.x + 3 * Math.pow(mt, 2) * t * cp1.x + 3 * mt * Math.pow(t, 2) * cp2.x + Math.pow(t, 3) * p2.x;
    const y = Math.pow(mt, 3) * p1.y + 3 * Math.pow(mt, 2) * t * cp1.y + 3 * mt * Math.pow(t, 2) * cp2.y + Math.pow(t, 3) * p2.y;
    return { x, y };
}

function drawRelations() {
    const svg = document.getElementById('svg-connections-layer');
    if (!svg) return;
    
    const pathsAndLabels = svg.querySelectorAll('path, g.relation-label');
    pathsAndLabels.forEach(el => el.remove());
    
    umlRelations.forEach(rel => {
        const sourceNode = umlNodes.find(n => n.id === rel.fromId);
        const targetNode = umlNodes.find(n => n.id === rel.toId);
        
        if (!sourceNode || !targetNode) return;
        
        const boxA = getNodeBox(sourceNode);
        const boxB = getNodeBox(targetNode);
        
        const { pA, pB } = getClosestPoints(boxA, boxB);
        const dist = Math.hypot(pA.x - pB.x, pA.y - pB.y);
        const offset = Math.min(100, Math.max(30, dist * 0.35));
        
        const cp1 = getBezierControlPoints(pA, pA.dir, offset);
        const cp2 = getBezierControlPoints(pB, pB.dir, offset);
        
        const d = `M ${pA.x} ${pA.y} C ${cp1.x} ${cp1.y} ${cp2.x} ${cp2.y} ${pB.x} ${pB.y}`;
        
        let markerEnd = '';
        let markerStart = '';
        let strokeDash = '';
        
        if (rel.type === 'Association') {
            markerEnd = 'url(#marker-association)';
        } else if (rel.type === 'Inheritance') {
            markerEnd = 'url(#marker-inheritance)';
        } else if (rel.type === 'Dependency') {
            markerEnd = 'url(#marker-association)';
            strokeDash = '5,5';
        } else if (rel.type === 'Realization') {
            markerEnd = 'url(#marker-inheritance)';
            strokeDash = '5,5';
        } else if (rel.type === 'Aggregation') {
            markerStart = 'url(#marker-aggregation)';
        } else if (rel.type === 'Composition') {
            markerStart = 'url(#marker-composition)';
        }
        
        const clickPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        clickPath.setAttribute('d', d);
        clickPath.setAttribute('class', 'connection-path-clickable');
        clickPath.addEventListener('click', () => {
            if (confirm(`Delete relationship: ${sourceNode.name} -> ${targetNode.name}?`)) {
                deleteRelation(rel.id);
            }
        });
        svg.appendChild(clickPath);
        
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', d);
        path.setAttribute('class', 'connection-path');
        if (markerStart) path.setAttribute('marker-start', markerStart);
        if (markerEnd) path.setAttribute('marker-end', markerEnd);
        if (strokeDash) path.setAttribute('stroke-dasharray', strokeDash);
        svg.appendChild(path);
        
        if (rel.label) {
            const mid = getBezierMidpoint(pA, cp1, cp2, pB);
            
            const labelGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            labelGroup.setAttribute('class', 'relation-label');
            labelGroup.setAttribute('transform', `translate(${mid.x}, ${mid.y})`);
            
            const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            rect.setAttribute('fill', 'var(--bg-secondary)');
            rect.setAttribute('rx', '4');
            rect.setAttribute('ry', '4');
            rect.setAttribute('stroke', 'var(--border-color)');
            rect.setAttribute('stroke-width', '1');
            
            const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            text.textContent = rel.label;
            text.setAttribute('font-size', '10px');
            text.setAttribute('font-family', 'Inter, sans-serif');
            text.setAttribute('fill', 'var(--text-secondary)');
            text.setAttribute('text-anchor', 'middle');
            text.setAttribute('dominant-baseline', 'middle');
            
            labelGroup.appendChild(rect);
            labelGroup.appendChild(text);
            svg.appendChild(labelGroup);
            
            const textLength = rel.label.length * 6 + 10;
            rect.setAttribute('width', textLength);
            rect.setAttribute('height', 16);
            rect.setAttribute('x', -textLength / 2);
            rect.setAttribute('y', -8);
        }
    });
}

function renderNodes() {
    const canvas = document.getElementById('relations-canvas');
    if (!canvas) return;
    
    const existing = canvas.querySelectorAll('.uml-class-node');
    existing.forEach(el => el.remove());
    
    umlNodes.forEach(node => {
        const nodeEl = document.createElement('div');
        nodeEl.id = `node-${node.id}`;
        nodeEl.className = `uml-class-node ${node.type}-node`;
        if (selectedNodeId === node.id) {
            nodeEl.classList.add('selected');
        }
        
        nodeEl.style.left = `${node.x}px`;
        nodeEl.style.top = `${node.y}px`;
        
        const header = document.createElement('div');
        header.className = 'node-header';
        
        const nameSpan = document.createElement('span');
        nameSpan.textContent = node.name;
        header.appendChild(nameSpan);
        
        const typeSpan = document.createElement('span');
        typeSpan.className = 'node-type-indicator';
        typeSpan.textContent = node.type;
        header.appendChild(typeSpan);
        
        nodeEl.appendChild(header);
        
        const sectionsWrapper = document.createElement('div');
        sectionsWrapper.className = 'node-sections-wrapper';
        
        if (node.attributes && node.attributes.length > 0) {
            const attrSec = document.createElement('div');
            attrSec.className = 'node-section';
            attrSec.innerHTML = `<div class="node-section-title">Attributes</div>`;
            node.attributes.forEach(attr => {
                const item = document.createElement('div');
                item.className = 'node-item';
                item.textContent = attr;
                attrSec.appendChild(item);
            });
            sectionsWrapper.appendChild(attrSec);
        }
        
        if (node.methods && node.methods.length > 0) {
            const methSec = document.createElement('div');
            methSec.className = 'node-section';
            methSec.innerHTML = `<div class="node-section-title">Methods</div>`;
            node.methods.forEach(meth => {
                const item = document.createElement('div');
                item.className = 'node-item';
                item.textContent = meth;
                methSec.appendChild(item);
            });
            sectionsWrapper.appendChild(methSec);
        }
        
        nodeEl.appendChild(sectionsWrapper);
        
        nodeEl.addEventListener('click', (e) => {
            e.stopPropagation();
            selectNode(node.id);
        });
        
        let isDragging = false;
        let startX = 0, startY = 0;
        let nodeStartX = 0, nodeStartY = 0;
        
        header.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            e.preventDefault();
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            nodeStartX = node.x;
            nodeStartY = node.y;
            activeDragNodeId = node.id;
            
            selectNode(node.id);
            
            const handleMouseMove = (moveEv) => {
                if (!isDragging) return;
                const dx = (moveEv.clientX - startX) / umlZoom;
                const dy = (moveEv.clientY - startY) / umlZoom;
                
                node.x = Math.max(0, Math.min(3000 - 210, nodeStartX + dx));
                node.y = Math.max(0, Math.min(3000 - 300, nodeStartY + dy));
                
                nodeEl.style.left = `${node.x}px`;
                nodeEl.style.top = `${node.y}px`;
                
                drawRelations();
            };
            
            const handleMouseUp = () => {
                isDragging = false;
                activeDragNodeId = null;
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
                saveUmlState();
            };
            
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
        });
        
        canvas.appendChild(nodeEl);
    });
    
    setTimeout(() => {
        drawRelations();
    }, 10);
}

function selectNode(nodeId) {
    selectedNodeId = nodeId;
    
    document.querySelectorAll('.uml-class-node').forEach(el => {
        if (el.id === `node-${nodeId}`) {
            el.classList.add('selected');
        } else {
            el.classList.remove('selected');
        }
    });
    
    const placeholder = document.getElementById('node-editor-placeholder');
    const editor = document.getElementById('active-node-editor');
    if (placeholder) placeholder.style.display = 'none';
    if (editor) editor.style.display = 'block';
    
    const node = umlNodes.find(n => n.id === nodeId);
    if (!node) return;
    
    const nameInput = document.getElementById('edit-node-name');
    if (nameInput) nameInput.value = node.name;
    
    renderEditAttributes(node);
    renderEditMethods(node);
}

function renderEditAttributes(node) {
    const container = document.getElementById('edit-node-attributes');
    if (!container) return;
    container.innerHTML = '';
    
    node.attributes.forEach((attr, idx) => {
        const row = document.createElement('div');
        row.className = 'input-item-row';
        
        const input = document.createElement('input');
        input.type = 'text';
        input.value = attr;
        input.addEventListener('input', (e) => {
            node.attributes[idx] = e.target.value;
            renderNodes();
            saveUmlState();
        });
        
        const delBtn = document.createElement('button');
        delBtn.className = 'btn-icon-danger';
        delBtn.innerHTML = '<i data-lucide="trash-2" style="width:14px;height:14px;"></i>';
        delBtn.addEventListener('click', () => {
            node.attributes.splice(idx, 1);
            renderEditAttributes(node);
            renderNodes();
            saveUmlState();
        });
        
        row.appendChild(input);
        row.appendChild(delBtn);
        container.appendChild(row);
    });
    if (window.lucide) lucide.createIcons();
}

function renderEditMethods(node) {
    const container = document.getElementById('edit-node-methods');
    if (!container) return;
    container.innerHTML = '';
    
    node.methods.forEach((meth, idx) => {
        const row = document.createElement('div');
        row.className = 'input-item-row';
        
        const input = document.createElement('input');
        input.type = 'text';
        input.value = meth;
        input.addEventListener('input', (e) => {
            node.methods[idx] = e.target.value;
            renderNodes();
            saveUmlState();
        });
        
        const delBtn = document.createElement('button');
        delBtn.className = 'btn-icon-danger';
        delBtn.innerHTML = '<i data-lucide="trash-2" style="width:14px;height:14px;"></i>';
        delBtn.addEventListener('click', () => {
            node.methods.splice(idx, 1);
            renderEditMethods(node);
            renderNodes();
            saveUmlState();
        });
        
        row.appendChild(input);
        row.appendChild(delBtn);
        container.appendChild(row);
    });
    if (window.lucide) lucide.createIcons();
}

function updateRelationshipDropdowns() {
    const relSource = document.getElementById('rel-source');
    const relTarget = document.getElementById('rel-target');
    
    if (!relSource || !relTarget) return;
    
    const optionsHtml = umlNodes.map(node => `<option value="${node.id}">${node.name}</option>`).join('');
    
    relSource.innerHTML = optionsHtml;
    relTarget.innerHTML = optionsHtml;
}

function createNewClass() {
    const name = prompt("Enter Class Name:", "NewClass");
    if (!name) return;
    
    const id = name.replace(/[^a-zA-Z0-9]/g, '');
    if (umlNodes.some(n => n.id === id)) {
        alert("A class with this name already exists!");
        return;
    }
    
    const viewport = document.getElementById('relations-viewport');
    let x = 100, y = 100;
    if (viewport) {
        const vw = viewport.clientWidth;
        const vh = viewport.clientHeight;
        x = (vw / 2 - umlPanX) / umlZoom - 100;
        y = (vh / 2 - umlPanY) / umlZoom - 100;
    }
    
    const newNode = {
        id: id,
        name: name,
        type: 'model',
        x: Math.max(50, x),
        y: Math.max(50, y),
        attributes: ['id: String'],
        methods: []
    };
    
    umlNodes.push(newNode);
    renderNodes();
    updateRelationshipDropdowns();
    selectNode(id);
    saveUmlState();
}

function duplicateNode(nodeId) {
    const node = umlNodes.find(n => n.id === nodeId);
    if (!node) return;
    
    let baseName = node.name + "Copy";
    let id = baseName.replace(/[^a-zA-Z0-9]/g, '');
    let counter = 1;
    while (umlNodes.some(n => n.id === id)) {
        baseName = node.name + "Copy" + counter;
        id = baseName.replace(/[^a-zA-Z0-9]/g, '');
        counter++;
    }
    
    const newNode = {
        id: id,
        name: baseName,
        type: node.type,
        x: node.x + 30,
        y: node.y + 30,
        attributes: [...node.attributes],
        methods: [...node.methods]
    };
    
    umlNodes.push(newNode);
    renderNodes();
    updateRelationshipDropdowns();
    selectNode(id);
    saveUmlState();
}

function deleteNode(nodeId) {
    if (!confirm(`Are you sure you want to delete class ${nodeId}?`)) return;
    
    umlNodes = umlNodes.filter(n => n.id !== nodeId);
    umlRelations = umlRelations.filter(rel => rel.fromId !== nodeId && rel.toId !== nodeId);
    
    selectedNodeId = null;
    
    const placeholder = document.getElementById('node-editor-placeholder');
    const editor = document.getElementById('active-node-editor');
    if (placeholder) placeholder.style.display = 'block';
    if (editor) editor.style.display = 'none';
    
    renderNodes();
    updateRelationshipDropdowns();
    saveUmlState();
}

function connectClasses() {
    const sourceSelect = document.getElementById('rel-source');
    const targetSelect = document.getElementById('rel-target');
    const typeSelect = document.getElementById('rel-type');
    
    if (!sourceSelect || !targetSelect || !typeSelect) return;
    
    const fromId = sourceSelect.value;
    const toId = targetSelect.value;
    const type = typeSelect.value;
    
    if (fromId === toId) {
        alert("Cannot connect a class to itself!");
        return;
    }
    
    const exists = umlRelations.some(rel => rel.fromId === fromId && rel.toId === toId && rel.type === type);
    if (exists) {
        alert("This relationship already exists!");
        return;
    }
    
    const label = prompt("Enter relationship label (optional):", "");
    
    const newRel = {
        id: `rel_${Date.now()}`,
        fromId: fromId,
        toId: toId,
        type: type,
        label: label || ''
    };
    
    umlRelations.push(newRel);
    drawRelations();
    saveUmlState();
}

function deleteRelation(relId) {
    umlRelations = umlRelations.filter(r => r.id !== relId);
    drawRelations();
    saveUmlState();
}

function fitDiagramToScreen() {
    if (umlNodes.length === 0) return;
    
    let minX = Infinity, minY = Infinity;
    let maxX = -Infinity, maxY = -Infinity;
    
    umlNodes.forEach(node => {
        minX = Math.min(minX, node.x);
        minY = Math.min(minY, node.y);
        maxX = Math.max(maxX, node.x + 210);
        maxY = Math.max(maxY, node.y + 250);
    });
    
    const viewport = document.getElementById('relations-viewport');
    if (!viewport) return;
    
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    
    const dw = maxX - minX + 100;
    const dh = maxY - minY + 100;
    
    const zoomX = vw / dw;
    const zoomY = vh / dh;
    let zoom = Math.min(zoomX, zoomY);
    zoom = Math.max(0.5, Math.min(2.0, zoom));
    
    const cx = minX + (maxX - minX) / 2;
    const cy = minY + (maxY - minY) / 2;
    
    umlZoom = zoom;
    umlPanX = vw / 2 - cx * umlZoom;
    umlPanY = vh / 2 - cy * umlZoom;
    
    updateCanvasTransform();
    drawRelations();
}

function generateMermaidCode() {
    let code = "classDiagram\n    direction TB\n\n";
    
    umlNodes.forEach(node => {
        code += `    class ${node.name} {\n`;
        node.attributes.forEach(attr => {
            code += `        +${attr}\n`;
        });
        node.methods.forEach(meth => {
            code += `        +${meth}\n`;
        });
        code += "    }\n\n";
    });
    
    umlRelations.forEach(rel => {
        const fromNode = umlNodes.find(n => n.id === rel.fromId);
        const toNode = umlNodes.find(n => n.id === rel.toId);
        if (!fromNode || !toNode) return;
        
        let symbol = '-->';
        if (rel.type === 'Association') symbol = '-->';
        else if (rel.type === 'Inheritance') symbol = '--|>';
        else if (rel.type === 'Dependency') symbol = '..>';
        else if (rel.type === 'Aggregation') symbol = 'o--';
        else if (rel.type === 'Composition') symbol = '*--';
        else if (rel.type === 'Realization') symbol = '..|>';
        
        let labelSuffix = rel.label ? ` : ${rel.label}` : '';
        code += `    ${fromNode.name} ${symbol} ${toNode.name}${labelSuffix}\n`;
    });
    
    return code;
}

function validateUml() {
    const alerts = [];
    const nameMap = new Map();
    
    umlNodes.forEach(node => {
        if (nameMap.has(node.name)) {
            alerts.push({
                type: 'error',
                message: `Duplicate class name detected: "${node.name}". Class names must be unique.`
            });
        } else {
            nameMap.set(node.name, node.id);
        }
        
        if (!/^[a-zA-Z0-9_]+$/.test(node.name)) {
            alerts.push({
                type: 'error',
                message: `Invalid class name: "${node.name}". Only alphanumeric characters and underscores are allowed.`
            });
        }
    });
    
    umlRelations.forEach(rel => {
        const fromExists = umlNodes.some(n => n.id === rel.fromId);
        const toExists = umlNodes.some(n => n.id === rel.toId);
        
        if (!fromExists) {
            alerts.push({
                type: 'error',
                message: `Relationship references non-existent source class: "${rel.fromId}".`
            });
        }
        if (!toExists) {
            alerts.push({
                type: 'error',
                message: `Relationship references non-existent target class: "${rel.toId}".`
            });
        }
    });
    
    return alerts;
}

function exportMermaidCode() {
    const code = generateMermaidCode();
    const alerts = validateUml();
    
    const alertContainer = document.getElementById('validation-alerts-container');
    if (alertContainer) {
        alertContainer.innerHTML = '';
        if (alerts.length > 0) {
            alerts.forEach(alert => {
                const div = document.createElement('div');
                div.className = `validation-alert-item ${alert.type}`;
                const icon = alert.type === 'error' ? 'alert-octagon' : 'alert-triangle';
                div.innerHTML = `
                    <i data-lucide="${icon}" style="width:16px;height:16px;flex-shrink:0;"></i>
                    <span>${alert.message}</span>
                `;
                alertContainer.appendChild(div);
            });
            if (window.lucide) lucide.createIcons();
        } else {
            const div = document.createElement('div');
            div.className = 'validation-alert-item success';
            div.style.backgroundColor = 'rgba(16, 185, 129, 0.1)';
            div.style.border = '1px solid rgba(16, 185, 129, 0.2)';
            div.style.color = 'var(--success)';
            div.innerHTML = `
                <i data-lucide="check-circle" style="width:16px;height:16px;flex-shrink:0;"></i>
                <span>All classes and relationships are valid. No issues detected!</span>
            `;
            alertContainer.appendChild(div);
            if (window.lucide) lucide.createIcons();
        }
    }
    
    const outputTextarea = document.getElementById('mermaid-code-output');
    if (outputTextarea) {
        outputTextarea.value = code;
    }
    
    const modal = document.getElementById('export-modal');
    if (modal) {
        modal.classList.add('active');
    }
}

function closeModal() {
    const modal = document.getElementById('export-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}

function copyToClipboard() {
    const outputTextarea = document.getElementById('mermaid-code-output');
    if (outputTextarea) {
        outputTextarea.select();
        document.execCommand('copy');
        
        const copyBtn = document.getElementById('btn-copy-mermaid');
        if (copyBtn) {
            const originalHtml = copyBtn.innerHTML;
            copyBtn.innerHTML = '<i data-lucide="check" style="width:16px;height:16px;"></i> Copied!';
            copyBtn.style.background = 'var(--success-gradient)';
            if (window.lucide) lucide.createIcons();
            
            setTimeout(() => {
                copyBtn.innerHTML = originalHtml;
                if (window.lucide) lucide.createIcons();
            }, 2000);
        }
    }
}

function setupUmlEventListeners() {
    const viewport = document.getElementById('relations-viewport');
    if (viewport) {
        let isSpacePressed = false;
        
        // Advanced Panning: Spacebar + Drag / Middle-click / Background drag
        window.addEventListener('keydown', (e) => {
            if (e.code === 'Space') {
                const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
                if (activeTag === 'input' || activeTag === 'textarea' || document.activeElement.isContentEditable) {
                    return;
                }
                
                if (activeTab === 'relations') {
                    e.preventDefault();
                    isSpacePressed = true;
                    viewport.style.cursor = 'grab';
                }
            }
        });
        
        window.addEventListener('keyup', (e) => {
            if (e.code === 'Space') {
                isSpacePressed = false;
                if (!isPanning) {
                    viewport.style.cursor = '';
                }
            }
        });
        
        viewport.addEventListener('mousedown', (e) => {
            const isMiddleClick = e.button === 1;
            const isTargetBackground = e.target.id === 'relations-viewport' || 
                                       e.target.id === 'relations-canvas-pan' || 
                                       e.target.id === 'relations-canvas' || 
                                       e.target.id === 'svg-connections-layer';
            
            if (isMiddleClick || isSpacePressed || isTargetBackground) {
                isPanning = true;
                panStart.x = e.clientX - umlPanX;
                panStart.y = e.clientY - umlPanY;
                viewport.style.cursor = 'grabbing';
                if (isMiddleClick || isSpacePressed) {
                    e.preventDefault(); // Prevent middle-click scroll icon or standard select behavior
                }
            }
        });
        
        document.addEventListener('mousemove', (e) => {
            if (isPanning) {
                umlPanX = e.clientX - panStart.x;
                umlPanY = e.clientY - panStart.y;
                updateCanvasTransform();
            }
        });
        
        document.addEventListener('mouseup', () => {
            if (isPanning) {
                isPanning = false;
                viewport.style.cursor = isSpacePressed ? 'grab' : '';
                saveUmlState();
            }
        });
        
        // Mouse Wheel Zoom centered on cursor
        viewport.addEventListener('wheel', (e) => {
            e.preventDefault(); // Prevent page scroll
            
            const rect = viewport.getBoundingClientRect();
            const cursorX = e.clientX - rect.left;
            const cursorY = e.clientY - rect.top;
            
            // Canvas coordinate under the cursor before zoom
            const canvasCursorX = (cursorX - umlPanX) / umlZoom;
            const canvasCursorY = (cursorY - umlPanY) / umlZoom;
            
            // Calculate new zoom level
            const zoomFactor = 1.1;
            let newZoom = umlZoom;
            if (e.deltaY < 0) {
                newZoom = Math.min(2.0, umlZoom * zoomFactor);
            } else {
                newZoom = Math.max(0.5, umlZoom / zoomFactor);
            }
            
            // Calculate new pan offsets so the cursor centers correctly on the same node coordinate
            umlPanX = cursorX - canvasCursorX * newZoom;
            umlPanY = cursorY - canvasCursorY * newZoom;
            umlZoom = newZoom;
            
            updateCanvasTransform();
            saveUmlState();
        }, { passive: false });
    }
    
    const zoomInBtn = document.getElementById('btn-zoom-in');
    if (zoomInBtn) {
        zoomInBtn.addEventListener('click', () => {
            umlZoom = Math.min(2.0, umlZoom + 0.1);
            updateCanvasTransform();
            saveUmlState();
        });
    }
    
    const zoomOutBtn = document.getElementById('btn-zoom-out');
    if (zoomOutBtn) {
        zoomOutBtn.addEventListener('click', () => {
            umlZoom = Math.max(0.5, umlZoom - 0.1);
            updateCanvasTransform();
            saveUmlState();
        });
    }
    
    const zoomResetBtn = document.getElementById('btn-zoom-reset');
    if (zoomResetBtn) {
        zoomResetBtn.addEventListener('click', () => {
            umlZoom = 1.0;
            umlPanX = 0;
            umlPanY = 0;
            updateCanvasTransform();
            saveUmlState();
        });
    }
    
    const zoomFitBtn = document.getElementById('btn-zoom-fit');
    if (zoomFitBtn) {
        zoomFitBtn.addEventListener('click', () => {
            fitDiagramToScreen();
        });
    }
    
    const saveBtn = document.getElementById('btn-save-uml');
    if (saveBtn) {
        saveBtn.addEventListener('click', () => {
            saveUmlState();
            alert("UML diagram layout and data successfully saved to localStorage!");
        });
    }
    
    const loadBtn = document.getElementById('btn-load-uml');
    if (loadBtn) {
        loadBtn.addEventListener('click', () => {
            if (loadUmlState()) {
                renderNodes();
                updateRelationshipDropdowns();
                updateCanvasTransform();
                alert("UML diagram layout and data successfully loaded!");
            } else {
                alert("No saved UML diagram found in localStorage!");
            }
        });
    }
    
    const clearBtn = document.getElementById('btn-clear-uml');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            if (confirm("Are you sure you want to clear the entire UML diagram? This will delete all classes and connections.")) {
                umlNodes = [];
                umlRelations = [];
                selectedNodeId = null;
                const placeholder = document.getElementById('node-editor-placeholder');
                const editor = document.getElementById('active-node-editor');
                if (placeholder) placeholder.style.display = 'block';
                if (editor) editor.style.display = 'none';
                renderNodes();
                updateRelationshipDropdowns();
                saveUmlState();
            }
        });
    }
    
    const defaultBtn = document.getElementById('btn-default-uml');
    if (defaultBtn) {
        defaultBtn.addEventListener('click', () => {
            if (confirm("Reset to default system architecture UML layout? This will overwrite your current changes.")) {
                const defaults = getDefaultUmlData();
                umlNodes = defaults.nodes;
                umlRelations = defaults.relations;
                umlZoom = 1.0;
                umlPanX = 0;
                umlPanY = 0;
                renderNodes();
                updateRelationshipDropdowns();
                updateCanvasTransform();
                saveUmlState();
            }
        });
    }
    
    const classNameInput = document.getElementById('edit-node-name');
    if (classNameInput) {
        classNameInput.addEventListener('input', (e) => {
            if (selectedNodeId) {
                const node = umlNodes.find(n => n.id === selectedNodeId);
                if (node) {
                    node.name = e.target.value;
                    renderNodes();
                    saveUmlState();
                }
            }
        });
    }
    
    const addAttrBtn = document.getElementById('btn-add-attribute');
    if (addAttrBtn) {
        addAttrBtn.addEventListener('click', () => {
            if (selectedNodeId) {
                const node = umlNodes.find(n => n.id === selectedNodeId);
                if (node) {
                    node.attributes.push('newAttr: String');
                    renderEditAttributes(node);
                    renderNodes();
                    saveUmlState();
                }
            }
        });
    }
    
    const addMethBtn = document.getElementById('btn-add-method');
    if (addMethBtn) {
        addMethBtn.addEventListener('click', () => {
            if (selectedNodeId) {
                const node = umlNodes.find(n => n.id === selectedNodeId);
                if (node) {
                    node.methods.push('newMethod()');
                    renderEditMethods(node);
                    renderNodes();
                    saveUmlState();
                }
            }
        });
    }
    
    const duplicateNodeBtn = document.getElementById('btn-duplicate-node');
    if (duplicateNodeBtn) {
        duplicateNodeBtn.addEventListener('click', () => {
            if (selectedNodeId) {
                duplicateNode(selectedNodeId);
            }
        });
    }
    
    const deleteNodeBtn = document.getElementById('btn-delete-node');
    if (deleteNodeBtn) {
        deleteNodeBtn.addEventListener('click', () => {
            if (selectedNodeId) {
                deleteNode(selectedNodeId);
            }
        });
    }
    
    const addRelationBtn = document.getElementById('btn-add-relation');
    if (addRelationBtn) {
        addRelationBtn.addEventListener('click', () => {
            connectClasses();
        });
    }
    
    const addNewClassBtn = document.getElementById('btn-add-new-class');
    if (addNewClassBtn) {
        addNewClassBtn.addEventListener('click', () => {
            createNewClass();
        });
    }
    
    const exportBtn = document.getElementById('btn-export-uml');
    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            exportMermaidCode();
        });
    }
    
    const closeModalBtn = document.getElementById('btn-close-modal');
    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', () => {
            closeModal();
        });
    }
    
    const copyMermaidBtn = document.getElementById('btn-copy-mermaid');
    if (copyMermaidBtn) {
        copyMermaidBtn.addEventListener('click', () => {
            copyToClipboard();
        });
    }
    
    if (viewport) {
        viewport.addEventListener('click', (e) => {
            if (e.target.id === 'relations-viewport' || e.target.id === 'relations-canvas-pan' || e.target.id === 'relations-canvas' || e.target.id === 'svg-connections-layer') {
                selectedNodeId = null;
                document.querySelectorAll('.uml-class-node').forEach(el => el.classList.remove('selected'));
                
                const placeholder = document.getElementById('node-editor-placeholder');
                const editor = document.getElementById('active-node-editor');
                if (placeholder) placeholder.style.display = 'block';
                if (editor) editor.style.display = 'none';
            }
        });
    }
}

