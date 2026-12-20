const MONTHS = [`Jan`, `Feb`, `Mar`, `Apr`, `May`, `Jun`, `Jul`, `Aug`, `Sep`, `Oct`, `Nov`, `Dec`];
const STORAGE_KEY = 'salaryData-v1';
const VALID_PAY_TYPES = new Set(['salary', 'hourly_full_time', 'hourly_part_time']);
const VALID_RAISE_TYPES = new Set(['merit', 'promotion', 'new_company']);
const RAISE_TYPE_LABELS = {
    merit: 'Merit / Annual Review',
    promotion: 'Promotion / Role Change',
    new_company: 'New Company / Job Switch'
};
const DEFAULT_PAY_TYPE = 'salary';
const MAX_HOURS_PER_WEEK = 168;

let salaryData = [];
let currentViewMode = 'target';
let currentChart = null;
let isSharedSnapshotMode = false;
let pendingSharedData = [];
let currentTheme = 'light';

/*
const Salaries = [
    {
        startDate: '2018-11-01',
        endDate: '2019-12-01',
        salary: 30000,
    },
    {
        startDate: '2020-01-01',
        endDate: '2023-05-01',
        salary: 40000,
    },
    {
        startDate: '2020-09-01',
        endDate: '2021-01-01',
        salary: 42000,
    },
    {
        startDate: '2021-01-01',
        endDate: '2021-06-01',
        salary: 50000,
    },
    {
        startDate: '2021-07-01',
        endDate: '2021-12-01',
        salary: 51000,
    },
    {
        startDate: '2022-01-01',
        endDate: '2021-01-01',
        salary: 56000,
    },
    {
        startDate: '2022-07-01',
        endDate: '2022-12-01',
        salary: 45000,
    },
    {
        startDate: '2023-01-01',
        endDate: '2023-12-01',
        salary: 56000,
    },
    {
        startDate: '2024-01-01',
        endDate: '2024-06-01',
        salary: 62000,
    },
    {
        startDate: '2024-07-01',
        endDate: '2024-11-01',
        salary: 70000,
    },
    {
        startDate: '2024-12-01',
        endDate: '2025-11-01',
        salary: 80000,
    },
    {
        startDate: '2025-12-01',
        endDate: '2026-05-01',
        salary: 85000,
    },
    {
        startDate: '2026-06-01',
        endDate: '2026-08-01',
        salary: 86000,
    },
];
*/

const starterSalaryData = [
    { id: 'salary-1', startDate: '2018-11-01', amount: 35360 },
    { id: 'salary-2', startDate: '2020-01-01', amount: 42536 },
    { id: 'salary-3', startDate: '2020-09-01', amount: 52536 },
    { id: 'salary-4', startDate: '2021-01-01', amount: 54217.15 },
    { id: 'salary-5', startDate: '2021-07-01', amount: 80000 },
    { id: 'salary-6', startDate: '2022-01-01', amount: 83280 },
    { id: 'salary-7', startDate: '2022-07-01', amount: 93773.28 },
    { id: 'salary-8', startDate: '2023-01-01', amount: 98461.94 },
    { id: 'salary-9', startDate: '2024-01-01', amount: 102400.48 },
    { id: 'salary-10', startDate: '2024-07-01', amount: 105472.49 },
    { id: 'salary-11', startDate: '2024-12-01', amount: 109691.39 },
    { id: 'salary-12', startDate: '2025-12-01', amount: 113000.39 },
    { id: 'salary-13', startDate: '2026-06-01', amount: 124800.39 },
];

document.addEventListener('DOMContentLoaded', () => {
    currentTheme = getStoredTheme();
    applyTheme(currentTheme);
    bindAppEvents();

    const urlParams = new URLSearchParams(window.location.search);
    const shareMode = urlParams.get('shareMode');
    const urlViewMode = urlParams.get('viewMode');
    if (urlViewMode === 'real' || urlViewMode === 'normalized') {
        currentViewMode = 'real';
    } else if (urlViewMode === 'target' || urlViewMode === 'dollar') {
        currentViewMode = 'target';
    } else if (shareMode === 'anonymized') {
        currentViewMode = 'real';
    }

    const urlData = getUrlPayload();
    if (urlData && urlData.length > 0) {
        isSharedSnapshotMode = true;
        pendingSharedData = urlData;
        salaryData = urlData;
    } else {
        isSharedSnapshotMode = false;
        pendingSharedData = [];
        salaryData = loadFromLocalStorage();
        if (!salaryData.length) {
            salaryData = [];
        }
    }

    applyCurrentMonthLimits();
    updatePayTypeUi();
    renderAll();
});

function bindAppEvents() {
    document.querySelectorAll('[data-dismissible-card]').forEach(card => {
        card.addEventListener('click', () => {
            card.classList.add('is-dismissed');
        });

        card.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                card.classList.add('is-dismissed');
            }
        });

        card.setAttribute('tabindex', '0');
        card.setAttribute('role', 'button');
    });

    document.getElementById('themeToggleButton')?.addEventListener('click', () => {
        currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
        applyTheme(currentTheme);
    });

    document.querySelectorAll('input[name="salaryType"]').forEach(radio => {
        radio.addEventListener('change', updatePayTypeUi);
    });

    document.getElementById('salaryForm').addEventListener('submit', (event) => {
        if (isSharedSnapshotMode) {
            event.preventDefault();
            return;
        }

        event.preventDefault();
        const idField = document.getElementById('salaryId');
        const dateField = document.getElementById('salaryDate');
        const amountField = document.getElementById('salaryAmount');
        const salaryType = getSelectedPayType();
        const hoursField = document.getElementById('hoursPerWeek');
        const raiseType = document.getElementById('raiseType').value;

        if (!dateField.value || !amountField.value) {
            return;
        }

        const payload = {
            id: idField.value || createId(),
            startDate: dateField.value,
            amount: Number(amountField.value),
            payType: salaryType,
            hoursPerWeek: salaryType === 'hourly_part_time' ? Number(hoursField.value || 0) : null,
            raiseType,
        };

        if (idField.value) {
            salaryData = salaryData.map(entry => entry.id === payload.id ? payload : entry);
        } else {
            salaryData.push(payload);
        }

        salaryData = sortSalaryData(salaryData);
        saveToLocalStorage(salaryData);
        resetSalaryForm();
        renderAll();
    });

    document.getElementById('cancelEditButton').addEventListener('click', resetSalaryForm);

    document.getElementById('toggleSalaryHistoryButton').addEventListener('click', () => {
        const panel = document.getElementById('salaryHistoryPanel');
        const isCollapsed = panel.classList.toggle('is-collapsed');
        const button = document.getElementById('toggleSalaryHistoryButton');
        button.textContent = isCollapsed ? 'Show salary history' : 'Hide salary history';
        button.setAttribute('aria-expanded', String(!isCollapsed));
    });

    document.getElementById('salaryList').addEventListener('click', (event) => {
        if (isSharedSnapshotMode) {
            return;
        }

        const button = event.target.closest('button[data-action]');
        if (!button) {
            return;
        }

        const { id, action } = button.dataset;
        if (action === 'delete') {
            salaryData = salaryData.filter(entry => entry.id !== id);
            saveToLocalStorage(salaryData);
            if (document.getElementById('salaryId').value === id) {
                resetSalaryForm();
            }
            renderAll();
        }

        if (action === 'edit') {
            const entry = salaryData.find(item => item.id === id);
            if (!entry) {
                return;
            }

            const payTypeInput = document.querySelector(`input[name="salaryType"][value="${entry.payType}"]`);
            const hoursField = document.getElementById('hoursPerWeek');
            const form = document.getElementById('salaryForm');

            document.getElementById('salaryId').value = entry.id;
            document.getElementById('salaryDate').value = entry.startDate;
            document.getElementById('salaryAmount').value = entry.amount;
            if (payTypeInput) {
                payTypeInput.checked = true;
            }
            if (hoursField) {
                hoursField.value = entry.payType === 'hourly_part_time'
                    ? String(Number(entry.hoursPerWeek || 0).toFixed(1))
                    : '20';
            }
            document.getElementById('raiseType').value = entry.raiseType;
            document.getElementById('salarySubmitButton').textContent = 'Update Salary';
            document.getElementById('cancelEditButton').classList.remove('hidden');
            form.classList.add('is-editing');
            updatePayTypeUi();
            form.scrollIntoView({ behavior: 'smooth', block: 'start' });
            form.animate([
                { boxShadow: '0 0 0 rgba(37, 99, 235, 0)' },
                { boxShadow: '0 0 0 4px rgba(37, 99, 235, 0.18)' },
                { boxShadow: '0 0 0 0 rgba(37, 99, 235, 0)' }
            ], {
                duration: 1200,
                easing: 'ease-out'
            });
        }
    });

    document.getElementById('salaryList').addEventListener('input', (event) => {
        if (isSharedSnapshotMode) {
            return;
        }

        const target = event.target;
        const { id, field } = target.dataset;
        if (!id || !field) {
            return;
        }

        const entry = salaryData.find(item => item.id === id);
        if (!entry) {
            return;
        }

        if (field === 'includeInGraph') {
            entry.includeInGraph = Boolean(target.checked);
            saveToLocalStorage(salaryData);
            renderAll();
            return;
        }

        if (document.getElementById('salaryId').value !== id) {
            event.preventDefault();
            target.value = getOriginalListValue(entry, field);
            return;
        }

        if (field === 'amount') {
            entry.amount = Number(target.value);
        } else if (field === 'payType') {
            entry.payType = target.value;
            if (entry.payType !== 'hourly_part_time') {
                entry.hoursPerWeek = null;
            }
        } else if (field === 'raiseType') {
            entry.raiseType = normalizeRaiseType(target.value);
        } else if (field === 'hoursPerWeek') {
            const nextHours = Math.min(MAX_HOURS_PER_WEEK, Math.max(1, Number(target.value || 0)));
            entry.hoursPerWeek = nextHours;
            target.value = String(nextHours.toFixed(1));
        } else {
            entry[field] = target.value;
        }

        salaryData = sortSalaryData(salaryData);
        saveToLocalStorage(salaryData);
        renderAll();
    });

    document.getElementById('clearDataButton').addEventListener('click', () => {
        if (!confirmClearData()) {
            return;
        }

        localStorage.removeItem(STORAGE_KEY);
        salaryData = [];
        resetSalaryForm();
        renderAll();
    });

    document.querySelectorAll('.view-toggle button').forEach(button => {
        button.addEventListener('click', () => {
            if (isAnonymizedShareLink() && button.dataset.view === 'target') {
                showShareStatus('Anonymized share links stay in real purchasing power view.');
                currentViewMode = 'real';
                renderViewButtons();
                renderChart();
                return;
            }

            currentViewMode = button.dataset.view;
            renderViewButtons();
            renderChart();
        });
    });

    document.getElementById('saveFromUrlButton').addEventListener('click', () => {
        saveToLocalStorage(salaryData);
        hideSavePrompt();
    });

    document.getElementById('dismissSavePromptButton').addEventListener('click', hideSavePrompt);

    document.getElementById('returnToMyDataButton').addEventListener('click', () => {
        const confirmed = window.confirm('Return to your saved data? You will need to open the shared link again if you want to view this snapshot later.');
        if (!confirmed) {
            return;
        }

        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete('salaryData');
        nextUrl.searchParams.delete('shareMode');
        nextUrl.searchParams.delete('viewMode');
        nextUrl.hash = '';
        window.location.href = nextUrl.toString();
    });

    document.getElementById('shareButton').addEventListener('click', () => {
        document.getElementById('shareModal').classList.remove('hidden');
        updateShareUi();
    });

    document.getElementById('exportReportButton').addEventListener('click', openReportModal);
    document.getElementById('closeReportModal').addEventListener('click', closeReportModal);
    document.getElementById('printReportButton').addEventListener('click', () => {
        closeReportModal();
        window.setTimeout(() => window.print(), 0);
    });

    document.getElementById('closeShareModal').addEventListener('click', () => {
        document.getElementById('shareModal').classList.add('hidden');
    });

    document.querySelectorAll('input[name="shareMode"]').forEach(radio => {
        radio.addEventListener('change', () => {
            updateShareUi();
        });
    });

    document.getElementById('exactShareConfirm').addEventListener('change', () => {
        updateShareUi();
    });

    document.getElementById('copyShareLinkButton').addEventListener('click', () => {
        const selectedMode = document.querySelector('input[name="shareMode"]:checked')?.value || 'anonymized';
        if (selectedMode === 'site') {
            copyShareLink('site');
            return;
        }

        copyShareLink(false);
    });

    document.getElementById('copyExactLinkButton').addEventListener('click', () => {
        copyShareLink(true);
    });
}

function confirmClearData() {
    return window.confirm('Clear all saved salary data from this browser? This cannot be undone.');
}

function createId() {
    return `salary-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function getStoredTheme() {
    const savedTheme = localStorage.getItem('truewage-theme');
    if (savedTheme === 'dark' || savedTheme === 'light') {
        return savedTheme;
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(theme) {
    currentTheme = theme === 'dark' ? 'dark' : 'light';
    document.body.setAttribute('data-theme', currentTheme);
    if (typeof localStorage !== 'undefined') {
        localStorage.setItem('truewage-theme', currentTheme);
    }
    const toggleButton = document.getElementById('themeToggleButton');
    if (toggleButton) {
        toggleButton.textContent = currentTheme === 'dark' ? 'Light mode' : 'Dark mode';
        toggleButton.setAttribute('aria-label', currentTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    }
}

function resetSalaryForm() {
    const form = document.getElementById('salaryForm');
    if (form) {
        form.classList.remove('is-editing');
    }
    document.getElementById('salaryForm').reset();
    document.getElementById('salaryId').value = '';
    document.getElementById('raiseType').value = 'merit';
    document.querySelector('input[name="salaryType"][value="salary"]').checked = true;
    document.getElementById('salarySubmitButton').textContent = 'Add Salary';
    document.getElementById('cancelEditButton').classList.add('hidden');
    applyCurrentMonthLimits();
    updatePayTypeUi();
}

function renderAll() {
    const viewOnlyBanner = document.getElementById('viewOnlyBanner');
    const returnToMyDataButton = document.getElementById('returnToMyDataButton');
    if (viewOnlyBanner) {
        viewOnlyBanner.classList.toggle('hidden', !isSharedSnapshotMode);
    }
    if (returnToMyDataButton) {
        returnToMyDataButton.classList.toggle('hidden', !isSharedSnapshotMode);
    }

    renderSalaryList();
    renderViewButtons();
    applyReadOnlyUi();
    const includedSalaryData = getIncludedSalaryData(salaryData);
    if (!salaryData.length) {
        renderEmptyChartState();
        renderSalaryStats();
        const subtitle = document.getElementById('salaryGraphSubtitle');
        if (subtitle) {
            subtitle.textContent = 'Add your first salary to start the chart.';
        }
        return;
    }
    if (!includedSalaryData.length) {
        renderEmptyChartState();
        renderSalaryStats();
        const subtitle = document.getElementById('salaryGraphSubtitle');
        if (subtitle) {
            subtitle.textContent = 'Enable at least one salary below to include it in the chart.';
        }
        return;
    }
    renderChart();
    renderSalaryStats();
}

function renderEmptyChartState() {
    const canvas = document.getElementById('salaryGraph');
    if (!canvas) {
        return;
    }

    if (currentChart) {
        currentChart.destroy();
        currentChart = null;
    }

    const context = canvas.getContext('2d');
    const chartSurface = currentTheme === 'dark' ? '#000000' : '#0f172a';
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = chartSurface;
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    context.lineWidth = 1;
    const gridLines = 5;
    for (let i = 0; i <= gridLines; i += 1) {
        const y = (canvas.height / gridLines) * i;
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(canvas.width, y);
        context.stroke();
    }

    for (let i = 0; i <= gridLines; i += 1) {
        const x = (canvas.width / gridLines) * i;
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, canvas.height);
        context.stroke();
    }

    context.fillStyle = 'rgba(255, 255, 255, 0.75)';
    context.font = '600 18px Arial';
    context.textAlign = 'center';
    context.fillText('Your chart will appear here', canvas.width / 2, canvas.height / 2 - 4);
    context.font = '400 12px Arial';
    context.fillStyle = 'rgba(255, 255, 255, 0.56)';
    context.fillText('Log a salary to start comparing pay to inflation', canvas.width / 2, canvas.height / 2 + 22);
}

function applyReadOnlyUi() {
    const form = document.getElementById('salaryForm');
    if (form) {
        const controls = form.querySelectorAll('input, button, select');
        controls.forEach(control => {
            if (control.id === 'salarySubmitButton' || control.id === 'cancelEditButton') {
                control.disabled = isSharedSnapshotMode;
            } else if (control.tagName === 'INPUT' || control.tagName === 'SELECT') {
                control.disabled = isSharedSnapshotMode;
            }
        });
    }

    const listButtons = document.querySelectorAll('#salaryList button[data-action]');
    listButtons.forEach(button => {
        button.disabled = isSharedSnapshotMode;
    });
}

function isAnonymizedShareLink() {
    return new URLSearchParams(window.location.search).get('shareMode') === 'anonymized';
}

function renderViewButtons() {
    const isAnonymizedLink = isAnonymizedShareLink();
    document.querySelectorAll('.view-toggle button').forEach(button => {
        const isSelected = button.dataset.view === currentViewMode;
        const isDollarButton = button.dataset.view === 'dollar';
        button.classList.toggle('is-active', isSelected);
        button.disabled = isAnonymizedLink && isDollarButton;
        button.setAttribute('aria-disabled', String(isAnonymizedLink && isDollarButton));
    });
}

function saveToLocalStorage(data) {
    const normalizedData = sanitizeSalaryData(data);
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizedData));
    } catch (error) {
        console.warn('Unable to save to localStorage.', error);
    }
    return normalizedData;
}

function loadFromLocalStorage() {
    try {
        const rawValue = localStorage.getItem(STORAGE_KEY);
        if (!rawValue) {
            return [];
        }

        const parsed = JSON.parse(rawValue);
        return sanitizeSalaryData(parsed);
    } catch (error) {
        console.warn('Unable to load from localStorage.', error);
        return [];
    }
}

function getCurrentMonthString() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function normalizeMonthString(value) {
    if (value === null || value === undefined) {
        return null;
    }

    const trimmedValue = String(value).trim();
    if (!trimmedValue) {
        return null;
    }

    const monthMatch = trimmedValue.match(/^\d{4}-\d{2}$/);
    if (monthMatch) {
        const [year, month] = trimmedValue.split('-');
        return `${year}-${month}`;
    }

    const dateMatch = trimmedValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateMatch) {
        const [, year, month] = dateMatch;
        return `${year}-${month}`;
    }

    const dateValue = new Date(trimmedValue);
    if (!Number.isNaN(dateValue.getTime())) {
        const year = dateValue.getUTCFullYear();
        const month = String(dateValue.getUTCMonth() + 1).padStart(2, '0');
        return `${year}-${month}`;
    }

    return null;
}

function normalizePayType(value) {
    return VALID_PAY_TYPES.has(value) ? value : DEFAULT_PAY_TYPE;
}

function normalizeRaiseType(value) {
    return VALID_RAISE_TYPES.has(value) ? value : 'merit';
}

function normalizeAmountValue(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) {
        return 0;
    }
    return Number(amount.toFixed(2));
}

function normalizeHoursValue(value) {
    const hours = Number(value);
    if (!Number.isFinite(hours) || hours <= 0) {
        return 0;
    }
    return Number(Math.min(MAX_HOURS_PER_WEEK, hours).toFixed(1));
}

function normalizeSalaryEntry(entry, index) {
    if (!entry || typeof entry !== 'object') {
        return null;
    }

    const startDate = normalizeMonthString(entry.startDate);
    if (!startDate) {
        return null;
    }

    const normalizedPayType = normalizePayType(entry.payType);
    const amount = normalizeAmountValue(entry.amount);

    return {
        id: entry.id || `salary-${Date.now()}-${index}`,
        startDate,
        amount,
        payType: normalizedPayType,
        hoursPerWeek: normalizedPayType === 'hourly_part_time' ? normalizeHoursValue(entry.hoursPerWeek) : null,
        raiseType: normalizeRaiseType(entry.raiseType),
        includeInGraph: entry.includeInGraph !== false,
    };
}

function applyCurrentMonthLimits() {
    const maxMonth = getCurrentMonthString();
    const monthInputs = document.querySelectorAll('input[type="month"]');
    monthInputs.forEach(input => {
        input.max = maxMonth;
        if (input.value && input.value > maxMonth) {
            input.value = maxMonth;
        }
    });
}

function sanitizeSalaryData(data) {
    if (!Array.isArray(data)) {
        return [];
    }

    const maxMonth = getCurrentMonthString();
    const normalizedEntries = data
        .map((entry, index) => normalizeSalaryEntry(entry, index))
        .filter(Boolean)
        .filter(entry => entry.startDate <= maxMonth);

    return sortSalaryData(normalizedEntries);
}

function sortSalaryData(data) {
    return [...data].sort((a, b) => {
        const dateA = new Date(`${a.startDate}-01T00:00:00Z`);
        const dateB = new Date(`${b.startDate}-01T00:00:00Z`);
        return dateA - dateB;
    });
}

function isEntryIncludedInGraph(entry) {
    return entry && typeof entry === 'object' ? entry.includeInGraph !== false : true;
}

function getIncludedSalaryData(data) {
    return sanitizeSalaryData(data || []).filter(isEntryIncludedInGraph);
}

function getSelectedPayType() {
    return document.querySelector('input[name="salaryType"]:checked')?.value || 'salary';
}

function getOriginalListValue(entry, field) {
    if (field === 'amount') {
        return Number(entry.amount || 0).toFixed(2);
    }
    if (field === 'hoursPerWeek') {
        const hours = Number(entry.hoursPerWeek || 0);
        return Number.isFinite(hours) ? String(hours.toFixed(1)) : '0.0';
    }
    return entry[field] ?? '';
}

function updatePayTypeUi() {
    const selectedType = getSelectedPayType();
    const partTimeWrapper = document.getElementById('partTimeHoursWrapper');
    const amountLabel = document.getElementById('amountLabel');
    const hoursField = document.getElementById('hoursPerWeek');

    const isPartTime = selectedType === 'hourly_part_time';
    partTimeWrapper.classList.toggle('hidden', !isPartTime);
    amountLabel.textContent = selectedType === 'salary' ? 'Amount' : 'Hourly rate';

    if (hoursField) {
        hoursField.max = String(MAX_HOURS_PER_WEEK);
        hoursField.min = '1';
        if (Number(hoursField.value) > MAX_HOURS_PER_WEEK) {
            hoursField.value = String(MAX_HOURS_PER_WEEK);
        }
    }
}

function getAnnualizedAmount(entry) {
    const amount = Number(entry.amount || 0);
    if (!entry || !Number.isFinite(amount)) {
        return 0;
    }

    switch (entry.payType) {
        case 'hourly_full_time':
            return amount * 40 * 52;
        case 'hourly_part_time':
            return amount * ((Number(entry.hoursPerWeek) || 0) * 52);
        default:
            return amount;
    }
}

function renderSalaryList() {
    const list = document.getElementById('salaryList');
    if (!list) {
        return;
    }

    if (!salaryData.length) {
        list.innerHTML = '<p class="empty-state">No salary entries yet. Add your first salary to begin.</p>';
        return;
    }

    const maxMonth = getCurrentMonthString();
    list.innerHTML = salaryData.map(entry => `
        <div class="salary-row">
            <input type="month" data-id="${entry.id}" data-field="startDate" value="${entry.startDate}" max="${maxMonth}" aria-label="Salary start month" ${isSharedSnapshotMode ? 'disabled' : ''}>
            <select data-id="${entry.id}" data-field="payType" aria-label="Salary type" ${isSharedSnapshotMode ? 'disabled' : ''}>
                <option value="salary" ${entry.payType === 'salary' ? 'selected' : ''}>Salary</option>
                <option value="hourly_full_time" ${entry.payType === 'hourly_full_time' ? 'selected' : ''}>Hourly (Full Time)</option>
                <option value="hourly_part_time" ${entry.payType === 'hourly_part_time' ? 'selected' : ''}>Hourly (Part Time)</option>
            </select>
            <select data-id="${entry.id}" data-field="raiseType" aria-label="Raise type" ${isSharedSnapshotMode ? 'disabled' : ''}>
                <option value="merit" ${entry.raiseType === 'merit' ? 'selected' : ''}>Merit / Annual Review</option>
                <option value="promotion" ${entry.raiseType === 'promotion' ? 'selected' : ''}>Promotion / Role Change</option>
                <option value="new_company" ${entry.raiseType === 'new_company' ? 'selected' : ''}>New Company / Job Switch</option>
            </select>
            <input type="number" min="0" step="0.01" data-id="${entry.id}" data-field="amount" value="${Number(entry.amount).toFixed(2)}" aria-label="Salary amount" ${isSharedSnapshotMode ? 'disabled' : ''}>
            ${entry.payType === 'hourly_part_time' ? `<input type="number" min="1" step="0.5" data-id="${entry.id}" data-field="hoursPerWeek" value="${Number(entry.hoursPerWeek || 0).toFixed(1)}" aria-label="Hours per week" ${isSharedSnapshotMode ? 'disabled' : ''}>` : '<span class="muted-label">-</span>'}
            <label class="include-toggle" aria-label="Include ${entry.startDate} in graph and stats">
                <input type="checkbox" data-id="${entry.id}" data-field="includeInGraph" ${isEntryIncludedInGraph(entry) ? 'checked' : ''} ${isSharedSnapshotMode ? 'disabled' : ''}>
                <span>Include</span>
            </label>
            <div class="salary-actions">
                <button type="button" data-action="edit" data-id="${entry.id}" ${isSharedSnapshotMode ? 'disabled' : ''}>Edit</button>
                <button type="button" class="delete-button" data-action="delete" data-id="${entry.id}" ${isSharedSnapshotMode ? 'disabled' : ''}>Delete</button>
            </div>
        </div>
    `).join('');
}

function encodeSharePayload(data) {
    const json = JSON.stringify(data);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    bytes.forEach((byte) => {
        binary += String.fromCharCode(byte);
    });

    return btoa(binary)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');
}

function decodeSharePayload(payload) {
    const normalizedPayload = payload
        .replace(/-/g, '+')
        .replace(/_/g, '/');
    const paddedPayload = normalizedPayload + '='.repeat((4 - (normalizedPayload.length % 4)) % 4);
    const binary = atob(paddedPayload);
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
}

function getUrlPayload() {
    const hashPayload = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
    if (hashPayload) {
        const decoded = deserializeData(hashPayload);
        if (decoded.length) {
            return decoded;
        }
    }

    const searchParam = new URLSearchParams(window.location.search).get('salaryData');
    if (searchParam) {
        const decoded = deserializeData(searchParam);
        if (decoded.length) {
            return decoded;
        }
    }

    return null;
}

function serializeData(data, anonymize = false) {
    const normalizedData = sanitizeSalaryData(data);
    if (!normalizedData.length) {
        return encodeSharePayload([]);
    }

    const payload = anonymize ? normalizedData.map((entry, index) => {
        const baseValue = Number(normalizedData[0].amount) || 100;
        return {
            ...entry,
            id: entry.id || `salary-${index + 1}`,
            amount: Number(((Number(entry.amount) / baseValue) * 100).toFixed(4)),
        };
    }) : normalizedData;

    return encodeSharePayload(payload);
}

function deserializeData(urlHash) {
    try {
        const cleanedValue = String(urlHash || '').replace(/^#/, '').trim();
        if (!cleanedValue) {
            return [];
        }

        const parsed = decodeSharePayload(cleanedValue);
        if (!Array.isArray(parsed)) {
            return [];
        }
        return sanitizeSalaryData(parsed);
    } catch (error) {
        console.warn('Unable to deserialize URL payload.', error);
        return [];
    }
}

function showSavePrompt(message = 'Save this salary history to this browser on this device?\nThis stays in local storage unless you choose to share it.') {
    const prompt = document.getElementById('savePrompt');
    const promptText = document.getElementById('savePromptText');
    if (prompt) {
        prompt.classList.remove('hidden');
    }
    if (promptText) {
        promptText.textContent = message;
    }
}

function hideSavePrompt() {
    const prompt = document.getElementById('savePrompt');
    if (prompt) {
        prompt.classList.add('hidden');
    }
}

function updateShareUi() {
    const selectedMode = document.querySelector('input[name="shareMode"]:checked').value;
    const exactWarning = document.getElementById('exactShareWarning');
    const exactCheckbox = document.getElementById('exactShareConfirm');
    const exactButton = document.getElementById('copyExactLinkButton');
    const genericButton = document.getElementById('copyShareLinkButton');

    const isExact = selectedMode === 'exact';
    const isSite = selectedMode === 'site';
    exactWarning.classList.toggle('hidden', !isExact);
    exactCheckbox.closest('label').classList.toggle('hidden', !isExact);
    exactButton.disabled = !isExact || !exactCheckbox.checked;

    genericButton.textContent = isSite ? 'Copy Site Link' : 'Copy Share Link';
    genericButton.classList.toggle('hidden', isExact);
    exactButton.classList.toggle('hidden', !isExact);
}

async function copyShareLink(mode) {
    const shareUrl = new URL(window.location.href);
    shareUrl.hash = '';
    shareUrl.searchParams.delete('salaryData');
    shareUrl.searchParams.delete('shareMode');
    shareUrl.searchParams.delete('viewMode');

    if (mode === 'site') {
        try {
            await navigator.clipboard.writeText(shareUrl.toString());
            showShareStatus('Site link copied to clipboard.');
        } catch (error) {
            console.warn('Clipboard copy failed.', error);
            showShareStatus('Clipboard access was blocked. Please copy the URL manually.');
        }
        return;
    }

    const exactMode = Boolean(mode);
    const payload = serializeData(salaryData, exactMode ? false : true);
    shareUrl.searchParams.set('salaryData', payload);
    shareUrl.searchParams.set('shareMode', exactMode ? 'exact' : 'anonymized');
    shareUrl.searchParams.set('viewMode', exactMode ? 'target' : 'real');

    try {
        await navigator.clipboard.writeText(shareUrl.toString());
        const statusText = exactMode ? 'Exact link copied to clipboard.' : 'Anonymized share link copied to clipboard.';
        showShareStatus(statusText);
    } catch (error) {
        console.warn('Clipboard copy failed.', error);
        showShareStatus('Clipboard access was blocked. Please copy the URL manually.');
    }
}

function showShareStatus(message) {
    const status = document.getElementById('shareStatus');
    status.textContent = message;
    status.classList.remove('hidden');
    window.setTimeout(() => {
        status.classList.add('hidden');
    }, 2200);
}

function openReportModal() {
    renderPrintReport();
    document.getElementById('reportModal').classList.remove('hidden');
}

function closeReportModal() {
    document.getElementById('reportModal').classList.add('hidden');
}

function renderPrintReport() {
    const report = document.getElementById('printReport');
    if (!report) {
        return;
    }

    const includedData = getIncludedSalaryData(salaryData);
    const firstEntry = includedData[0];
    const currentEntry = includedData.at(-1);
    const periodStats = calculatePeriodCompensationStats(includedData);
    const initialAmount = firstEntry ? getAnnualizedAmount(firstEntry) : 0;
    const currentAmount = currentEntry ? getAnnualizedAmount(currentEntry) : 0;
    const periodStart = firstEntry ? formatReportMonth(firstEntry.startDate) : 'start';
    const periodEnd = currentEntry ? formatReportMonth(currentEntry.startDate) : 'end';

    report.innerHTML = `
        <header class="print-report-header">
            <p class="section-kicker">TrueWage.co</p>
            <h1>Real-Wage Performance Report</h1>
            <p class="print-report-period">From ${periodStart} to ${periodEnd}</p>
        </header>
        <section class="print-summary print-overview">
            <div><span>Initial pay</span><strong class="numeric">${formatCurrency(initialAmount)}</strong></div>
            <div><span>Current pay</span><strong class="numeric">${formatCurrency(currentAmount)}</strong></div>
            <div><span>Pay growth after inflation</span><strong class="numeric">${formatSignedPercent(periodStats.inflationAdjustedChangePercent)}</strong></div>
        </section>
        ${renderReportPayCharts(includedData)}
        <h2>Historical adjustment log</h2>
        <table>
            <thead><tr><th scope="col">Date</th><th scope="col" class="numeric">Annual pay</th><th scope="col">Raise type</th><th scope="col" class="numeric">Pay increase</th><th scope="col" class="numeric">Pay increase after inflation</th></tr></thead>
            <tbody>${includedData.map((entry, index) => {
                const previous = includedData[index - 1];
                const previousAmount = previous ? getAnnualizedAmount(previous) : 0;
                const change = previousAmount ? ((getAnnualizedAmount(entry) / previousAmount) - 1) * 100 : null;
                const cumulativeInflationAdjustedChange = index > 0
                    ? getInflationAdjustedChangePercent(includedData[0], entry)
                    : null;
                return `<tr><td>${formatReportMonth(entry.startDate)}</td><td class="numeric">${formatCurrency(getAnnualizedAmount(entry))}</td><td>${RAISE_TYPE_LABELS[entry.raiseType]}</td><td class="numeric">${change === null ? 'Starting point' : formatSignedPercent(change)}</td><td class="numeric">${cumulativeInflationAdjustedChange === null ? 'Starting point' : formatSignedPercent(cumulativeInflationAdjustedChange)}</td></tr>`;
            }).join('')}</tbody>
        </table>
        <h2>Change from ${periodStart} to ${periodEnd}</h2>
        <section class="print-summary print-period-summary">
            <div><span>Total compensation increase</span><strong class="numeric">${formatCurrency(periodStats.totalIncrease)} (${formatSignedPercent(periodStats.totalChangePercent)})</strong></div>
            <div><span>Total pay increase after inflation</span><strong class="numeric">${formatCurrency(periodStats.inflationAdjustedIncrease)} (${formatSignedPercent(periodStats.inflationAdjustedChangePercent)})</strong></div>
        </section>
        <footer class="print-method-note">Inflation adjustments use the U.S. Bureau of Labor Statistics Consumer Price Index for All Urban Consumers (CPI-U), U.S. city average, All items (series CUUR0000SA0), using the monthly values included with this report.</footer>
    `;
}

function renderReportPayCharts(data) {
    if (!data.length) {
        return '';
    }

    return `${renderReportPayChart(data, 'target')}\n${renderReportPayChart(data, 'real-value')}`;
}

function renderReportPayChart(data, chartMode) {
    const isRealValueChart = chartMode === 'real-value';

    const width = 760;
    const height = 210;
    const plotLeft = 58;
    const plotRight = 16;
    const plotTop = 28;
    const plotBottom = 34;
    const plotWidth = width - plotLeft - plotRight;
    const plotHeight = height - plotTop - plotBottom;
    const startingAmount = getAnnualizedAmount(data[0]);
    const startingCPI = getCPIForMonthValue(data[0].startDate);
    const points = data.map((entry, index) => {
        const amount = getAnnualizedAmount(entry);
        const cpi = getCPIForMonthValue(entry.startDate);
        const mustEarnAmount = getInflationRequiredSalaryAmount(startingAmount, startingCPI, cpi);
        const realValueAmount = getSalaryInStartingDollars(amount, startingCPI, cpi);
        const x = data.length === 1
            ? plotLeft + (plotWidth / 2)
            : plotLeft + (plotWidth * index / (data.length - 1));
        return { entry, amount, mustEarnAmount, realValueAmount, x };
    });
    const pointValues = isRealValueChart
        ? points.flatMap(point => [point.realValueAmount, startingAmount])
        : points.flatMap(point => [point.amount, point.mustEarnAmount]);
    const pointMax = Math.max(...pointValues, 1);
    const pointMin = Math.min(...pointValues);
    const axisPadding = Math.max((pointMax - pointMin) * 0.08, 1);
    const maxValue = pointMax + axisPadding;
    const minValue = pointMin - axisPadding;
    const valueRange = Math.max(maxValue - minValue, 1);
    const yForValue = value => plotTop + plotHeight - ((value - minValue) / valueRange * plotHeight);
    const actualValues = isRealValueChart ? points.map(point => point.realValueAmount) : points.map(point => point.amount);
    const comparisonValues = isRealValueChart ? points.map(() => startingAmount) : points.map(point => point.mustEarnAmount);
    const actualPath = points.map((point, index) => `${index ? 'L' : 'M'} ${point.x.toFixed(1)} ${yForValue(actualValues[index]).toFixed(1)}`).join(' ');
    const comparisonPath = points.map((point, index) => `${index ? 'L' : 'M'} ${point.x.toFixed(1)} ${yForValue(comparisonValues[index]).toFixed(1)}`).join(' ');
    const lossAreaPaths = points.slice(1).map((point, index) => {
        const previous = points[index];
        if (comparisonValues[index + 1] <= actualValues[index + 1] && comparisonValues[index] <= actualValues[index]) {
            return '';
        }

        return `M ${previous.x.toFixed(1)} ${yForValue(comparisonValues[index]).toFixed(1)} L ${point.x.toFixed(1)} ${yForValue(comparisonValues[index + 1]).toFixed(1)} L ${point.x.toFixed(1)} ${yForValue(actualValues[index + 1]).toFixed(1)} L ${previous.x.toFixed(1)} ${yForValue(actualValues[index]).toFixed(1)} Z`;
    }).filter(Boolean).map(path => `<path d="${path}" class="report-chart-loss-area"/>`).join('');
    const gridValues = [0, 0.5, 1].map(ratio => minValue + valueRange * ratio);
    const gridLines = gridValues.map(value => {
        const y = yForValue(value).toFixed(1);
        return `<line x1="${plotLeft}" y1="${y}" x2="${width - plotRight}" y2="${y}" class="report-chart-grid"/><text x="${plotLeft - 8}" y="${Number(y) + 3}" text-anchor="end" class="report-chart-axis">${formatCompactCurrency(value)}</text>`;
    }).join('');
    const dots = points.map((point, index) => `<circle cx="${point.x.toFixed(1)}" cy="${yForValue(actualValues[index]).toFixed(1)}" r="3" class="report-chart-actual-dot"/><circle cx="${point.x.toFixed(1)}" cy="${yForValue(comparisonValues[index]).toFixed(1)}" r="3" class="report-chart-inflation-dot"/>`).join('');
    const startLabel = formatReportMonth(data[0].startDate);
    const endLabel = formatReportMonth(data.at(-1).startDate);

    const chartTitle = isRealValueChart ? 'Real value of your salary' : 'Target vs. actual';
    const actualLabel = isRealValueChart ? 'Your salary in starting dollars' : 'Actual salary';
    const comparisonLabel = isRealValueChart ? 'Starting salary buying power' : 'Must earn to keep up';

    return `<figure class="print-report-chart">
        <figcaption><strong>${chartTitle}</strong><span><i class="report-chart-key actual"></i>${actualLabel} <i class="report-chart-key inflation"></i>${comparisonLabel}</span></figcaption>
        <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${actualLabel} compared with ${comparisonLabel} from ${startLabel} to ${endLabel}">
            ${gridLines}
            ${lossAreaPaths}
            <path d="${actualPath}" class="report-chart-actual-line"/>
            <path d="${comparisonPath}" class="report-chart-inflation-line"/>
            ${dots}
            <text x="${plotLeft}" y="${height - 8}" class="report-chart-axis">${startLabel}</text>
            <text x="${width - plotRight}" y="${height - 8}" text-anchor="end" class="report-chart-axis">${endLabel}</text>
        </svg>
    </figure>`;
}

function getInflationRequiredSalaryAmount(startingAmount, startingCPI, salaryCPI) {
    if (!startingCPI || !salaryCPI) {
        return startingAmount;
    }

    return startingAmount * (salaryCPI / startingCPI);
}

function getSalaryInStartingDollars(amount, startingCPI, salaryCPI) {
    if (!startingCPI || !salaryCPI) {
        return amount;
    }

    return amount * (startingCPI / salaryCPI);
}

function calculatePeriodCompensationStats(data) {
    const safeData = getIncludedSalaryData(data || []);
    if (!safeData.length) {
        return {
            totalIncrease: 0,
            totalChangePercent: 0,
            inflationAdjustedStartingAnnual: 0,
            inflationAdjustedIncrease: 0,
            inflationAdjustedChangePercent: 0,
        };
    }

    const firstEntry = safeData[0];
    const lastEntry = safeData.at(-1);
    const startingAnnual = getAnnualizedAmount(firstEntry);
    const endingAnnual = getAnnualizedAmount(lastEntry);
    const startCPI = getCPIForMonthValue(firstEntry.startDate);
    const endCPI = getCPIForMonthValue(lastEntry.startDate);
    const inflationAdjustedStartingAnnual = startCPI && endCPI
        ? startingAnnual * (endCPI / startCPI)
        : startingAnnual;
    const totalIncrease = endingAnnual - startingAnnual;
    const inflationAdjustedIncrease = endingAnnual - inflationAdjustedStartingAnnual;

    return {
        totalIncrease,
        totalChangePercent: startingAnnual ? (totalIncrease / startingAnnual) * 100 : 0,
        inflationAdjustedStartingAnnual,
        inflationAdjustedIncrease,
        inflationAdjustedChangePercent: inflationAdjustedStartingAnnual
            ? (inflationAdjustedIncrease / inflationAdjustedStartingAnnual) * 100
            : 0,
    };
}

function getInflationAdjustedChangePercent(previousEntry, entry) {
    const previousAmount = getAnnualizedAmount(previousEntry);
    const currentAmount = getAnnualizedAmount(entry);
    const previousCPI = getCPIForMonthValue(previousEntry.startDate);
    const currentCPI = getCPIForMonthValue(entry.startDate);

    if (!previousAmount || !previousCPI || !currentCPI) {
        return null;
    }

    const inflationAdjustedPreviousAmount = previousAmount * (currentCPI / previousCPI);
    return ((currentAmount / inflationAdjustedPreviousAmount) - 1) * 100;
}

function formatReportMonth(dateString) {
    const [year, month] = String(dateString || '').split('-').map(Number);
    if (!year || !month) {
        return dateString || '';
    }

    return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
    });
}

function formatSignedPercent(value) {
    const numericValue = Number(value);
    const sign = numericValue > 0 ? '+' : '';
    return `${sign}${numericValue.toFixed(1)}%`;
}

function formatCurrency(amount) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0
    }).format(Number(amount || 0));
}

function formatCompactCurrency(value) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) {
        return '$0';
    }

    const prefix = numericValue < 0 ? '-' : '';
    const absValue = Math.abs(numericValue);

    if (absValue < 1000) {
        return `${prefix}$${absValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
    }

    const compactValue = new Intl.NumberFormat('en-US', {
        notation: 'compact',
        maximumFractionDigits: 1,
        minimumFractionDigits: 0
    }).format(absValue).replace(/K$/i, 'k');

    return `${prefix}$${compactValue}`;
}

function displayCombinedSalaryGraph(salaries, viewMode = currentViewMode) {
    const activeSalaries = getIncludedSalaryData(salaries || []);
    if (!activeSalaries || activeSalaries.length === 0) {
        return;
    }

    const sortedSalaries = sortSalaryData(activeSalaries);
    const initialSalary = getAnnualizedAmount(sortedSalaries[0]);
    const startingCPI = getCPIForMonthValue(sortedSalaries[0].startDate);
    const dateLabels = sortedSalaries.map(entry => formatReportMonth(entry.startDate));
    const actualSalary = sortedSalaries.map(entry => getAnnualizedAmount(entry));
    const cpiValues = sortedSalaries.map(entry => getCPIForMonthValue(entry.startDate));
    const realPay = actualSalary.map((amount, index) => getSalaryInStartingDollars(amount, startingCPI, cpiValues[index]));
    const requiredPay = actualSalary.map(() => initialSalary);
    const inflationTarget = actualSalary.map((amount, index) => getInflationRequiredSalaryAmount(initialSalary, startingCPI, cpiValues[index]));
    const isRealView = viewMode === 'real';

    const subtitle = document.getElementById('salaryGraphSubtitle');
    if (subtitle) {
        subtitle.textContent = isRealView
            ? 'Real purchasing power in starting-year dollars.'
            : 'Actual salary compared with what you needed to earn to keep up with inflation.';
    }

    const ctx = document.getElementById('salaryGraph').getContext('2d');

    if (currentChart) {
        currentChart.destroy();
    }

    currentChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: dateLabels,
            datasets: isRealView ? [{
                label: 'Starting Purchasing Power Baseline',
                data: requiredPay,
                borderColor: '#94a3b8',
                borderDash: [5, 5],
                borderWidth: 2,
                pointRadius: 0,
                fill: false
            }, {
                label: 'Real Pay (In Starting Base Dollars)',
                data: realPay,
                borderColor: '#2563eb',
                backgroundColor: 'rgba(37, 99, 235, 0.1)',
                borderWidth: 2,
                pointRadius: 3,
                pointHoverRadius: 5,
                pointBackgroundColor: '#2563eb',
                fill: true
            }] : [{
                label: 'Actual Salary',
                data: actualSalary,
                borderColor: '#2563eb',
                backgroundColor: 'rgba(37, 99, 235, 0.1)',
                borderWidth: 2,
                pointRadius: 3,
                pointHoverRadius: 5,
                pointBackgroundColor: '#2563eb',
                fill: true
            }, {
                label: 'Must Earn to Keep Up',
                data: inflationTarget,
                borderColor: '#94a3b8',
                borderDash: [5, 5],
                borderWidth: 2,
                pointRadius: 0,
                fill: false
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: {
                mode: 'nearest',
                intersect: false
            },
            spanGaps: true,
            layout: {
                padding: {
                    left: 4,
                    right: 8,
                    top: 8,
                    bottom: 0
                }
            },
            plugins: {
                tooltip: {
                    callbacks: {
                        label: (context) => {
                            const value = Number(context.parsed.y);
                            return `${context.dataset.label}: $${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    display: true,
                    ticks: {
                        maxTicksLimit: 10,
                        autoSkip: true,
                        maxRotation: 0,
                        minRotation: 0
                    }
                },
                y: {
                    beginAtZero: false,
                    grace: '8%',
                    ticks: {
                        maxTicksLimit: 6,
                        padding: 2,
                        autoSkip: true,
                        font: {
                            size: window.innerWidth < 560 ? 10 : 11
                        },
                        callback: (value) => {
                            return formatCompactCurrency(value);
                        }
                    },
                    title: {
                        display: false,
                        text: isRealView ? 'Starting-year dollars' : 'Annual dollars',
                        padding: { top: 0, bottom: 8 }
                    }
                }
            }
        }
    });
}

function calculateSalaryStats(data) {
    const safeData = getIncludedSalaryData(data || []);
    if (!safeData.length) {
        return {
            startingAnnualSalary: 0,
            currentAnnualSalary: 0,
            totalChangePercent: 0,
            annualizedGrowthPercent: 0,
            inflationAdjustedChangePercent: 0,
            inflationAdjustedAnnualizedGrowthPercent: 0,
            cumulativeInflationPercent: 0,
            averageAnnualIncrease: 0,
            realAnnualIncrease: 0,
        };
    }

    const firstEntry = safeData[0];
    const lastEntry = safeData[safeData.length - 1];
    const firstAnnual = getAnnualizedAmount(firstEntry) || 0;
    const currentAnnual = getAnnualizedAmount(lastEntry) || 0;

    const totalChangePercent = firstAnnual ? ((currentAnnual - firstAnnual) / firstAnnual) * 100 : 0;
    const timeInYears = getYearsBetweenDates(firstEntry.startDate, lastEntry.startDate);
    const annualizedGrowthPercent = timeInYears > 0 && firstAnnual > 0
        ? ((Math.pow(currentAnnual / firstAnnual, 1 / timeInYears) - 1) * 100)
        : 0;

    const startCPI = getCPIForMonthValue(firstEntry.startDate);
    const latestCPIDate = getCurrentMonthString();
    const latestCPI = getCPIForMonthValue(latestCPIDate);

    const cumulativeInflationPercent = startCPI && latestCPI
        ? ((latestCPI / startCPI) - 1) * 100
        : 0;

    const inflationAdjustedCurrentAnnual = startCPI && latestCPI && currentAnnual > 0
        ? currentAnnual * (startCPI / latestCPI)
        : currentAnnual;

    const yearsToLatest = Math.max(getYearsBetweenDates(firstEntry.startDate, latestCPIDate), 1 / 12);
    const inflationAdjustedChangePercent = startCPI && latestCPI && firstAnnual > 0
        ? ((inflationAdjustedCurrentAnnual / firstAnnual) - 1) * 100
        : 0;
    const inflationAdjustedAnnualizedGrowthPercent = startCPI && latestCPI && firstAnnual > 0
        ? ((Math.pow(inflationAdjustedCurrentAnnual / firstAnnual, 1 / yearsToLatest) - 1) * 100)
        : 0;

    const averageAnnualIncrease = timeInYears > 0 ? (currentAnnual - firstAnnual) / timeInYears : 0;
    const realAnnualIncrease = startCPI && latestCPI && yearsToLatest > 0
        ? (inflationAdjustedCurrentAnnual - firstAnnual) / yearsToLatest
        : 0;

    return {
        startingAnnualSalary: firstAnnual,
        currentAnnualSalary: currentAnnual,
        totalChangePercent,
        annualizedGrowthPercent,
        inflationAdjustedChangePercent,
        inflationAdjustedAnnualizedGrowthPercent,
        cumulativeInflationPercent,
        averageAnnualIncrease,
        realAnnualIncrease,
    };
}

function getYearsBetweenDates(startDate, endDate) {
    const start = new Date(`${startDate}-01T00:00:00Z`);
    const end = new Date(`${endDate}-01T00:00:00Z`);
    const monthsBetween = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth());
    return Math.max(monthsBetween / 12, 1 / 12);
}

function getCPIForMonthValue(dateString) {
    if (!dateString || typeof dateString !== 'string') {
        return null;
    }

    if (typeof CPI === 'undefined' || !CPI) {
        return null;
    }

    const [year, month] = dateString.split('-');
    if (!year || !month) {
        return null;
    }

    const normalizedMonth = Number(month) >= 1 && Number(month) <= 12
        ? MONTHS[Number(month) - 1]
        : month;

    return cpiForYearMonth(year, normalizedMonth);
}

function renderSalaryStats() {
    const panel = document.getElementById('salaryStatsPanel');
    const statsGrid = document.getElementById('salaryStatsGrid');
    if (!panel || !statsGrid) {
        return;
    }

    const includedSalaryData = getIncludedSalaryData(salaryData);
    if (!salaryData.length || !includedSalaryData.length) {
        panel.classList.add('hidden');
        return;
    }

    panel.classList.remove('hidden');

    const stats = calculateSalaryStats(includedSalaryData);
    const cards = [
        {
            label: 'Starting salary',
            value: formatCurrency(stats.startingAnnualSalary),
            helper: 'first annualized salary',
            help: 'The first salary in your list, annualized into a yearly number so it matches later salary entries.'
        },
        {
            label: 'Current salary',
            value: formatCurrency(stats.currentAnnualSalary),
            helper: 'latest annualized salary',
            help: 'The most recent salary in your history, annualized so it is directly comparable to earlier years.'
        },
        {
            label: 'Total change',
            value: `${formatSignedPercent(stats.totalChangePercent)}`,
            helper: 'vs first salary',
            help: 'Percentage change from your first logged salary to your latest salary. This is purely nominal, before inflation.'
        },
        {
            label: 'Annualized growth',
            value: `${formatSignedPercent(stats.annualizedGrowthPercent)}`,
            helper: 'nominal yearly increase',
            help: 'Average yearly percentage gain in salary, treating the whole change as a compound rate over time.'
        },
        {
            label: 'Real annualized growth',
            value: `${formatSignedPercent(stats.inflationAdjustedAnnualizedGrowthPercent)}`,
            helper: 'since first salary, adjusted to current CPI',
            help: 'Formula: ((currentSalary × (startingCPI / currentCPI)) / startingSalary)^(1 / yearsSinceStart) - 1. This annualizes your salary growth after inflation by comparing your salary to the equivalent value in today’s dollars.'
        },
        {
            label: 'Inflation since start',
            value: `${formatSignedPercent(stats.cumulativeInflationPercent)}`,
            helper: 'CPI increase',
            help: 'How much prices have risen since your first salary date according to CPI. This is the inflation effect the salary growth has to overcome.'
        },
        {
            label: 'Real wage change',
            value: `${formatSignedPercent(stats.inflationAdjustedChangePercent)}`,
            helper: 'first salary vs today’s CPI-adjusted value',
            help: 'Formula: ((currentSalary × (startingCPI / currentCPI)) / startingSalary) - 1. This shows the total change in salary after inflation, using today’s purchasing power to adjust the current salary back to the starting CPI.'
        },
        {
            label: 'Avg yearly raise (nominal)',
            value: formatCurrency(stats.averageAnnualIncrease),
            helper: 'current dollars, before inflation',
            help: 'Average annual raise in raw dollars, before accounting for inflation. This is the raise in nominal terms.'
        },
        {
            label: 'Real yearly raise',
            value: formatCurrency(stats.realAnnualIncrease),
            helper: 'inflation-adjusted, compared to start',
            help: 'Average annual raise after inflation, expressed in today’s purchasing power relative to your starting salary.'
        }
    ];

    statsGrid.innerHTML = cards.map(card => `
        <div class="stat-card">
            <div class="stat-header">
                <div class="stat-label">${card.label}</div>
                <button class="stat-info" type="button" aria-label="More about ${card.label}" title="${card.help}">i</button>
            </div>
            <div class="stat-value">${card.value}</div>
            <div class="stat-helper">${card.helper}</div>
        </div>
    `).join('');
}

function renderChart() {
    displayCombinedSalaryGraph(getIncludedSalaryData(salaryData), currentViewMode);
}

function addMonthsToDateString(dateString, months) {
    const safeDateString = `${dateString}-01`;
    const date = new Date(`${safeDateString}T00:00:00Z`);
    const month = date.getUTCMonth();
    const year = date.getUTCFullYear();
    const target = new Date(Date.UTC(year, month + months, 1));
    return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}`;
}

function displayCPI() {
    const cpiDataDiv = document.getElementById('cpi-data');
    if (cpiDataDiv) {
        cpiDataDiv.textContent = `test \n ${CPI[2022].Apr}`;
    }
}

function cpiHasValue(year, month) {
    return cpiForYearMonth(year, month) !== null;
}

function cpiForYearMonth(year, month) {
    const numericYear = Number(year);
    const monthKey = typeof month === 'string' && month.length === 2 && /^\d{2}$/.test(month)
        ? MONTHS[Number(month) - 1]
        : month;
    const yearData = CPI[numericYear];

    if (yearData && yearData[monthKey] !== undefined) {
        return yearData[monthKey];
    }

    const monthIndex = MONTHS.indexOf(monthKey);
    if (yearData && monthIndex >= 0) {
        for (let i = monthIndex; i >= 0; i--) {
            const previousMonth = MONTHS[i];
            if (yearData[previousMonth] !== undefined) {
                return yearData[previousMonth];
            }
        }
    }

    const years = Object.keys(CPI)
        .map(Number)
        .filter(yearValue => yearValue <= numericYear)
        .sort((a, b) => b - a);

    for (const previousYear of years) {
        const previousYearData = CPI[previousYear];
        if (!previousYearData) continue;

        for (let i = MONTHS.length - 1; i >= 0; i--) {
            const previousMonth = MONTHS[i];
            if (previousYearData[previousMonth] !== undefined) {
                return previousYearData[previousMonth];
            }
        }
    }

    return null;
}

function getCPIForRange(startYear, startMonth, endYear, endMonth) {
    const cpis = [];
    const startMonthIdx = MONTHS.indexOf(startMonth);
    const endMonthIdx = MONTHS.indexOf(endMonth);

    for (let i = startYear; i <= endYear; i++) {
        let monthStart = (String(i) === String(startYear)) ? startMonthIdx : 0;
        let monthEnd = (String(i) === String(endYear)) ? endMonthIdx : MONTHS.length - 1;

        for (let j = monthStart; j <= monthEnd; j++) {
            const value = cpiForYearMonth(i, MONTHS[j]);
            if (value !== null) {
                cpis.push(value);
            }
        }
    }
    return cpis;
}

function getFixedCPIArray(startYear, startMonth, endYear, endMonth) {
    const cpis = [];
    const startMonthIdx = MONTHS.indexOf(startMonth);
    const endMonthIdx = MONTHS.indexOf(endMonth);

    const day1CPI = cpiForYearMonth(startYear, startMonth);
    if (day1CPI === null) {
        return cpis;
    }

    for (let i = startYear; i <= endYear; i++) {
        let monthStart = (String(i) === String(startYear)) ? startMonthIdx : 0;
        let monthEnd = (String(i) === String(endYear)) ? endMonthIdx : MONTHS.length - 1;

        for (let j = monthStart; j <= monthEnd; j++) {
            cpis.push(day1CPI);
        }
    }
    return cpis;
}

function inflationDifference(startCPI, endCPI) {
    if (startCPI === null || startCPI === undefined || startCPI === 0 ||
        endCPI === null || endCPI === undefined || endCPI === 0) {
        return 0;
    }

    return startCPI / endCPI;
}

function inflationAdjust(value, startCPI, endCPI) {
    return value * inflationDifference(startCPI, endCPI);
}

function getEffectiveSalaryValues(startSalary, cpiForRange) {
    if (!cpiForRange || cpiForRange.length === 0) {
        return [];
    }

    const effectiveSalary = [];
    for (let i = 0; i < cpiForRange.length; i++) {
        const startCPI = cpiForRange[0];
        effectiveSalary.push(startSalary * inflationDifference(startCPI, cpiForRange[i]));
    }
    return effectiveSalary;
}

function getLabelsForRange(startYear, startMonth, endYear, endMonth) {
    const labels = [];
    for (let i = startYear; i <= endYear; i++) {
        let monthStart = (String(i) === String(startYear)) ? MONTHS.indexOf(startMonth) : 0;
        let monthEnd = (String(i) === String(endYear)) ? MONTHS.indexOf(endMonth) : MONTHS.length - 1;

        for (let j = monthStart; j <= monthEnd; j++) {
            labels.push(`${i}|${MONTHS[j]}`);
        }
    }
    return labels;
}

function getAllCPI() {
    return getAvailableCPIEntries().map(entry => entry.value);
}

function getAllCPILabels() {
    return getAvailableCPIEntries().map(entry => `${entry.year}|${entry.month}`);
}

function getAvailableCPIEntries() {
    const maxMonth = getCurrentMonthString();
    const entries = [];

    Object.keys(CPI).forEach(year => {
        MONTHS.forEach(month => {
            const monthNumber = String(MONTHS.indexOf(month) + 1).padStart(2, '0');
            const value = CPI[year][month];
            if (Number.isFinite(value) && `${year}-${monthNumber}` <= maxMonth) {
                entries.push({ year, month, value });
            }
        });
    });

    return entries;
}

function displayCPIGraph() {
    const ctx = document.getElementById('cpiGraph').getContext('2d');
    
    // Define the labels and CPI data
    const labels = getAllCPILabels();
    const cpiData = getAllCPI(); // Example CPI data

    new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels, // Update labels
            datasets: [{
                label: 'CPI Data',
                data: cpiData, // Update data
                borderColor: 'rgba(75, 192, 192, 1)',
                borderWidth: 1
            }]
        },
        options: {
            scales: {
                y: {
                    beginAtZero: true
                }
            }
        }
    });
}