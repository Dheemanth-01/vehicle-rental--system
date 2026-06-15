/**
 * Vehicle Rental System - Frontend Controller & Local DB Simulator
 * 
 * This file handles all dynamic DOM manipulation, form validation,
 * API operations, search filtering, and automatic cost calculations.
 * 
 * HYBRID MODE: If the app is opened directly via the file:// protocol, 
 * or if the server is offline, it automatically falls back to an in-browser
 * LocalStorage database containing the identical schema and sample records.
 * This guarantees it works instantly for presentations.
 */

const API_BASE = '/api';
let useSimulation = false;

// Sample/Initial Database Records (Matches CSV defaults)
const INITIAL_CUSTOMERS = [
    { id: 'C101', name: 'John Doe', phone: '9876543210', address: '123 Maple St' },
    { id: 'C102', name: 'Jane Smith', phone: '8765432109', address: '456 Oak Ave' },
    { id: 'C103', name: 'Bob Johnson', phone: '7654321098', address: '789 Pine Rd' }
];

const INITIAL_VEHICLES = [
    { id: 'V101', name: 'Toyota Camry', type: 'Sedan', rentPerDay: 50, status: 'Available' },
    { id: 'V102', name: 'Ford Explorer', type: 'SUV', rentPerDay: 75, status: 'Rented' },
    { id: 'V103', name: 'Tesla Model S', type: 'Luxury', rentPerDay: 120, status: 'Available' },
    { id: 'V104', name: 'Harley Davidson', type: 'Bike', rentPerDay: 35, status: 'Available' }
];

const INITIAL_RENTALS = [
    { id: 'R101', customerId: 'C101', vehicleId: 'V101', rentalDate: '2026-06-01', returnDate: '2026-06-05', totalAmount: 200 },
    { id: 'R102', customerId: 'C102', vehicleId: 'V102', rentalDate: '2026-06-08', returnDate: '', totalAmount: '' }
];

// Helper to seed localStorage databases if missing
function seedSimulationDB() {
    if (!localStorage.getItem('vrs_customers')) {
        localStorage.setItem('vrs_customers', JSON.stringify(INITIAL_CUSTOMERS));
    }
    if (!localStorage.getItem('vrs_vehicles')) {
        localStorage.setItem('vrs_vehicles', JSON.stringify(INITIAL_VEHICLES));
    }
    if (!localStorage.getItem('vrs_rentals')) {
        localStorage.setItem('vrs_rentals', JSON.stringify(INITIAL_RENTALS));
    }
}

// Local Database Operation Simulators
const LocalDB = {
    getCustomers: () => JSON.parse(localStorage.getItem('vrs_customers')),
    saveCustomers: (data) => localStorage.setItem('vrs_customers', JSON.stringify(data)),
    
    getVehicles: () => JSON.parse(localStorage.getItem('vrs_vehicles')),
    saveVehicles: (data) => localStorage.setItem('vrs_vehicles', JSON.stringify(data)),
    
    getRentals: () => JSON.parse(localStorage.getItem('vrs_rentals')),
    saveRentals: (data) => localStorage.setItem('vrs_rentals', JSON.stringify(data)),

    // Customer CRUD
    customers: {
        list: () => LocalDB.getCustomers(),
        create: (payload) => {
            const list = LocalDB.getCustomers();
            let nextIdNum = 101;
            if (list.length > 0) {
                const maxId = Math.max(...list.map(c => parseInt(c.id.substring(1)) || 100));
                nextIdNum = maxId + 1;
            }
            const newItem = { id: `C${nextIdNum}`, ...payload };
            list.push(newItem);
            LocalDB.saveCustomers(list);
            return newItem;
        },
        update: (id, payload) => {
            const list = LocalDB.getCustomers();
            const idx = list.findIndex(c => c.id === id);
            if (idx === -1) throw new Error('Customer not found');
            list[idx] = { ...list[idx], ...payload };
            LocalDB.saveCustomers(list);
            return list[idx];
        },
        delete: (id) => {
            const rentals = LocalDB.getRentals();
            const hasActiveRental = rentals.some(r => r.customerId === id && !r.returnDate);
            if (hasActiveRental) {
                throw new Error('Cannot delete customer. They currently have an active vehicle rental.');
            }
            const list = LocalDB.getCustomers();
            const filtered = list.filter(c => c.id !== id);
            if (list.length === filtered.length) throw new Error('Customer not found');
            LocalDB.saveCustomers(filtered);
            return { message: 'Customer deleted' };
        }
    },

    // Vehicle CRUD
    vehicles: {
        list: () => LocalDB.getVehicles(),
        create: (payload) => {
            const list = LocalDB.getVehicles();
            let nextIdNum = 101;
            if (list.length > 0) {
                const maxId = Math.max(...list.map(v => parseInt(v.id.substring(1)) || 100));
                nextIdNum = maxId + 1;
            }
            const newItem = { id: `V${nextIdNum}`, status: 'Available', ...payload };
            list.push(newItem);
            LocalDB.saveVehicles(list);
            return newItem;
        },
        update: (id, payload) => {
            const list = LocalDB.getVehicles();
            const idx = list.findIndex(v => v.id === id);
            if (idx === -1) throw new Error('Vehicle not found');
            list[idx] = { ...list[idx], ...payload };
            LocalDB.saveVehicles(list);
            return list[idx];
        },
        delete: (id) => {
            const list = LocalDB.getVehicles();
            const vehicle = list.find(v => v.id === id);
            if (!vehicle) throw new Error('Vehicle not found');
            if (vehicle.status === 'Rented') throw new Error('Cannot delete vehicle. It is currently rented.');
            const filtered = list.filter(v => v.id !== id);
            LocalDB.saveVehicles(filtered);
            return { message: 'Vehicle deleted' };
        }
    },

    // Rental operations
    rentals: {
        list: () => {
            const rentals = LocalDB.getRentals();
            const customers = LocalDB.getCustomers();
            const vehicles = LocalDB.getVehicles();
            return rentals.map(r => {
                const c = customers.find(x => x.id === r.customerId);
                const v = vehicles.find(y => y.id === r.vehicleId);
                return {
                    ...r,
                    customerName: c ? c.name : 'Unknown Customer',
                    vehicleName: v ? v.name : 'Unknown Vehicle',
                    vehicleType: v ? v.type : 'N/A',
                    rentPerDay: v ? v.rentPerDay : 0
                };
            });
        },
        create: (payload) => {
            const vehicles = LocalDB.getVehicles();
            const vIdx = vehicles.findIndex(v => v.id === payload.vehicleId);
            if (vIdx === -1) throw new Error('Vehicle not found');
            if (vehicles[vIdx].status !== 'Available') throw new Error('Vehicle is already rented');

            const customers = LocalDB.getCustomers();
            if (!customers.some(c => c.id === payload.customerId)) throw new Error('Customer not found');

            // Set vehicle rented
            vehicles[vIdx].status = 'Rented';
            LocalDB.saveVehicles(vehicles);

            const rentals = LocalDB.getRentals();
            let nextIdNum = 101;
            if (rentals.length > 0) {
                const maxId = Math.max(...rentals.map(r => parseInt(r.id.substring(1)) || 100));
                nextIdNum = maxId + 1;
            }
            const newRental = {
                id: `R${nextIdNum}`,
                customerId: payload.customerId,
                vehicleId: payload.vehicleId,
                rentalDate: payload.rentalDate,
                returnDate: '',
                totalAmount: ''
            };
            rentals.push(newRental);
            LocalDB.saveRentals(rentals);
            return newRental;
        },
        returnVehicle: (payload) => {
            const rentals = LocalDB.getRentals();
            const rIdx = rentals.findIndex(r => r.id === payload.rentalId);
            if (rIdx === -1) throw new Error('Rental record not found');
            
            const rental = rentals[rIdx];
            if (rental.returnDate) throw new Error('Vehicle has already been returned');

            const vehicles = LocalDB.getVehicles();
            const vIdx = vehicles.findIndex(v => v.id === rental.vehicleId);
            if (vIdx === -1) throw new Error('Vehicle not found');

            const rentPerDay = parseFloat(vehicles[vIdx].rentPerDay);
            const rDate = new Date(rental.rentalDate);
            const retDate = new Date(payload.returnDate);
            
            if (retDate < rDate) throw new Error('Return date cannot be earlier than rental date');

            const diffTime = Math.abs(retDate - rDate);
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 1;
            const totalAmount = diffDays * rentPerDay;

            // Update rental record
            rental.returnDate = payload.returnDate;
            rental.totalAmount = totalAmount;
            LocalDB.saveRentals(rentals);

            // Set vehicle available
            vehicles[vIdx].status = 'Available';
            LocalDB.saveVehicles(vehicles);

            return {
                ...rental,
                diffDays,
                rentPerDay,
                vehicleName: vehicles[vIdx].name
            };
        }
    }
};

// Toast Notification System
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) {
        const newContainer = document.createElement('div');
        newContainer.id = 'toast-container';
        newContainer.className = 'toast-container';
        document.body.appendChild(newContainer);
    }
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <span>${message}</span>
        <button class="toast-close" onclick="this.parentElement.remove()">&times;</button>
    `;
    
    document.getElementById('toast-container').appendChild(toast);
    
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px)';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// Custom Fetch / Simulation Wrapper
async function apiCall(endpoint, method = 'GET', data = null) {
    if (useSimulation) {
        // Run simulated local DB operations
        return new Promise((resolve, reject) => {
            setTimeout(() => {
                try {
                    if (endpoint === '/customers') {
                        if (method === 'GET') resolve(LocalDB.customers.list());
                        else if (method === 'POST') resolve(LocalDB.customers.create(data));
                    } else if (endpoint.startsWith('/customers/')) {
                        const id = endpoint.split('/').pop();
                        if (method === 'PUT') resolve(LocalDB.customers.update(id, data));
                        else if (method === 'DELETE') resolve(LocalDB.customers.delete(id));
                    } else if (endpoint === '/vehicles') {
                        if (method === 'GET') resolve(LocalDB.vehicles.list());
                        else if (method === 'POST') resolve(LocalDB.vehicles.create(data));
                    } else if (endpoint.startsWith('/vehicles/')) {
                        const id = endpoint.split('/').pop();
                        if (method === 'PUT') resolve(LocalDB.vehicles.update(id, data));
                        else if (method === 'DELETE') resolve(LocalDB.vehicles.delete(id));
                    } else if (endpoint === '/rentals') {
                        if (method === 'GET') resolve(LocalDB.rentals.list());
                        else if (method === 'POST') resolve(LocalDB.rentals.create(data));
                    } else if (endpoint === '/rentals/return') {
                        if (method === 'POST') resolve(LocalDB.rentals.returnVehicle(data));
                    } else {
                        reject(new Error('API Endpoint simulated mock not found'));
                    }
                } catch (e) {
                    showToast(e.message, 'danger');
                    reject(e);
                }
            }, 100);
        });
    }

    // Standard API server requests
    const options = {
        method,
        headers: { 'Content-Type': 'application/json' }
    };
    if (data) options.body = JSON.stringify(data);
    
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, options);
        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.error || `HTTP Error ${response.status}`);
        }
        return result;
    } catch (err) {
        showToast(err.message, 'danger');
        console.error(`API Server offline. Falling back to local LocalStorage database. Error details:`, err);
        // Fallback to simulation mode immediately on network errors
        enableSimulationMode();
        return apiCall(endpoint, method, data);
    }
}

// Enable simulation mode and append badge to Navbar
function enableSimulationMode() {
    if (useSimulation) return;
    useSimulation = true;
    seedSimulationDB();
    console.log("=========================================================");
    console.log("   VRS LOCAL STORAGE SIMULATOR ACTIVATED");
    console.log("   (API Server not detected. Direct file:// or off-host)");
    console.log("=========================================================");
    
    // Add beautiful database mode badge to navbar
    const brand = document.querySelector('.nav-brand');
    if (brand && !document.getElementById('db-mode-badge')) {
        const badge = document.createElement('span');
        badge.id = 'db-mode-badge';
        badge.className = 'badge badge-info';
        badge.style.marginLeft = '12px';
        badge.style.fontSize = '0.7rem';
        badge.style.verticalAlign = 'middle';
        badge.innerText = 'LocalStorage DB';
        brand.appendChild(badge);
    }
}

// Navigation mobile toggler and setup
document.addEventListener('DOMContentLoaded', () => {
    // Detect environment
    if (window.location.protocol === 'file:') {
        enableSimulationMode();
    } else {
        // Do a quick ping check to see if API works, otherwise simulate
        fetch(`${API_BASE}/vehicles`, { method: 'HEAD' })
            .catch(() => {
                enableSimulationMode();
                // re-initialize the page controllers now that mode changed
                triggerControllerInit();
            });
    }

    const toggleBtn = document.querySelector('.nav-toggle');
    const navLinks = document.querySelector('.nav-links');
    if (toggleBtn && navLinks) {
        toggleBtn.addEventListener('click', () => {
            navLinks.classList.toggle('active');
        });
    }
    
    // Auto-activate nav menu items
    const path = window.location.pathname;
    const page = path.split('/').pop() || 'index.html';
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        const link = item.querySelector('a');
        if (link && link.getAttribute('href') === page) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });

    triggerControllerInit();
});

function triggerControllerInit() {
    const path = window.location.pathname;
    const page = path.split('/').pop() || 'index.html';

    if (page === 'index.html' || page === '') {
        initDashboard();
    } else if (page === 'customer.html') {
        initCustomerPage();
    } else if (page === 'vehicle.html') {
        initVehiclePage();
    } else if (page === 'rental.html') {
        initRentalPage();
    } else if (page === 'return.html') {
        initReturnPage();
    } else if (page === 'records.html') {
        initRecordsPage();
    }
}

/* ==========================================================================
   1. DASHBOARD PAGE CONTROLLER (index.html)
   ========================================================================== */
async function initDashboard() {
    try {
        const customers = await apiCall('/customers');
        const vehicles = await apiCall('/vehicles');
        const rentals = await apiCall('/rentals');

        // Calculate KPIs
        const totalCustomers = customers.length;
        const availableVehicles = vehicles.filter(v => v.status === 'Available').length;
        const activeRentals = rentals.filter(r => !r.returnDate).length;
        
        let totalRevenue = 0;
        rentals.forEach(r => {
            if (r.totalAmount) {
                totalRevenue += parseFloat(r.totalAmount);
            }
        });

        // Set KPI fields on dashboard
        const revEl = document.getElementById('kpi-revenue');
        if (revEl) revEl.innerText = `$${totalRevenue.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
        
        const actEl = document.getElementById('kpi-active');
        if (actEl) actEl.innerText = activeRentals;
        
        const vehEl = document.getElementById('kpi-vehicles');
        if (vehEl) vehEl.innerText = availableVehicles;
        
        const custEl = document.getElementById('kpi-customers');
        if (custEl) custEl.innerText = totalCustomers;

        // Populate Recent Rentals
        const tbody = document.getElementById('recent-rentals-body');
        if (tbody) {
            tbody.innerHTML = '';
            
            // Sort rentals by ID descending
            const sortedRentals = [...rentals].sort((a, b) => {
                const numA = parseInt(a.id.substring(1)) || 0;
                const numB = parseInt(b.id.substring(1)) || 0;
                return numB - numA;
            }).slice(0, 5);

            if (sortedRentals.length === 0) {
                tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No rental records found.</td></tr>`;
                return;
            }

            sortedRentals.forEach(r => {
                const tr = document.createElement('tr');
                const badgeClass = r.returnDate ? 'badge-success' : 'badge-warning';
                const statusText = r.returnDate ? 'Returned' : 'Rented';
                const returnVal = r.returnDate ? r.returnDate : 'Active';

                tr.innerHTML = `
                    <td><strong>${r.id}</strong></td>
                    <td>${r.customerName} <span style="font-size:0.8rem;color:var(--text-secondary);">(${r.customerId})</span></td>
                    <td>${r.vehicleName} <span style="font-size:0.8rem;color:var(--text-secondary);">(${r.vehicleId})</span></td>
                    <td>${r.rentalDate}</td>
                    <td>${returnVal}</td>
                    <td><span class="badge ${badgeClass}">${statusText}</span></td>
                `;
                tbody.appendChild(tr);
            });
        }
    } catch (err) {
        console.error('Error initializing Dashboard:', err);
    }
}

/* ==========================================================================
   2. CUSTOMER PAGE CONTROLLER (customer.html)
   ========================================================================== */
let allCustomers = [];
let editCustomerId = null;

async function initCustomerPage() {
    const form = document.getElementById('customer-form');
    const tableBody = document.getElementById('customer-table-body');
    const searchInput = document.getElementById('search-customer');
    const cancelBtn = document.getElementById('btn-cancel-edit');

    async function loadCustomers() {
        try {
            allCustomers = await apiCall('/customers');
            renderCustomers(allCustomers);
        } catch (e) {
            console.error('Error getting customers:', e);
        }
    }

    function renderCustomers(list) {
        if (!tableBody) return;
        tableBody.innerHTML = '';

        if (list.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="5" class="empty-state">No customers match the criteria.</td></tr>`;
            return;
        }

        list.forEach(c => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${c.id}</strong></td>
                <td>${c.name}</td>
                <td>${c.phone}</td>
                <td>${c.address}</td>
                <td>
                    <div class="btn-group">
                        <button class="btn btn-secondary btn-sm edit-btn" data-id="${c.id}">Edit</button>
                        <button class="btn btn-danger btn-sm delete-btn" data-id="${c.id}">Delete</button>
                    </div>
                </td>
            `;
            tableBody.appendChild(tr);
        });

        tableBody.querySelectorAll('.edit-btn').forEach(btn => {
            btn.addEventListener('click', () => editCustomer(btn.dataset.id));
        });
        tableBody.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', () => deleteCustomer(btn.dataset.id));
        });
    }

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            const filtered = allCustomers.filter(c => 
                c.id.toLowerCase().includes(query) || 
                c.name.toLowerCase().includes(query) || 
                c.phone.includes(query) ||
                c.address.toLowerCase().includes(query)
            );
            renderCustomers(filtered);
        });
    }

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const nameInput = document.getElementById('cust-name');
            const phoneInput = document.getElementById('cust-phone');
            const addressInput = document.getElementById('cust-address');

            nameInput.classList.remove('is-invalid');
            phoneInput.classList.remove('is-invalid');
            addressInput.classList.remove('is-invalid');

            let isValid = true;
            if (!nameInput.value.trim()) {
                nameInput.classList.add('is-invalid');
                isValid = false;
            }
            if (!phoneInput.value.trim() || !/^\d{10}$/.test(phoneInput.value.trim())) {
                phoneInput.classList.add('is-invalid');
                isValid = false;
            }
            if (!addressInput.value.trim()) {
                addressInput.classList.add('is-invalid');
                isValid = false;
            }

            if (!isValid) return;

            const payload = {
                name: nameInput.value.trim(),
                phone: phoneInput.value.trim(),
                address: addressInput.value.trim()
            };

            try {
                if (editCustomerId) {
                    await apiCall(`/customers/${editCustomerId}`, 'PUT', payload);
                    showToast('Customer updated successfully');
                    resetForm();
                } else {
                    await apiCall('/customers', 'POST', payload);
                    showToast('Customer registered successfully');
                    form.reset();
                }
                loadCustomers();
            } catch (err) {}
        });
    }

    function editCustomer(id) {
        const customer = allCustomers.find(c => c.id === id);
        if (!customer) return;

        editCustomerId = id;
        document.getElementById('cust-name').value = customer.name;
        document.getElementById('cust-phone').value = customer.phone;
        document.getElementById('cust-address').value = customer.address;

        document.getElementById('form-card-title').innerText = `Edit Customer: ${id}`;
        document.getElementById('btn-submit-cust').innerText = 'Update Customer';
        if (cancelBtn) cancelBtn.style.display = 'inline-flex';
    }

    async function deleteCustomer(id) {
        if (confirm(`Are you sure you want to delete customer ${id}?`)) {
            try {
                await apiCall(`/customers/${id}`, 'DELETE');
                showToast('Customer deleted successfully');
                loadCustomers();
                if (editCustomerId === id) {
                    resetForm();
                }
            } catch (err) {}
        }
    }

    function resetForm() {
        editCustomerId = null;
        if (form) form.reset();
        document.getElementById('form-card-title').innerText = 'Add Customer';
        document.getElementById('btn-submit-cust').innerText = 'Add Customer';
        if (cancelBtn) cancelBtn.style.display = 'none';
    }

    if (cancelBtn) {
        cancelBtn.addEventListener('click', resetForm);
    }

    loadCustomers();
}

/* ==========================================================================
   3. VEHICLE PAGE CONTROLLER (vehicle.html)
   ========================================================================== */
let allVehicles = [];
let editVehicleId = null;

async function initVehiclePage() {
    const form = document.getElementById('vehicle-form');
    const tableBody = document.getElementById('vehicle-table-body');
    const searchInput = document.getElementById('search-vehicle');
    const cancelBtn = document.getElementById('btn-cancel-edit');

    async function loadVehicles() {
        try {
            allVehicles = await apiCall('/vehicles');
            renderVehicles(allVehicles);
        } catch (e) {
            console.error('Error fetching vehicles:', e);
        }
    }

    function renderVehicles(list) {
        if (!tableBody) return;
        tableBody.innerHTML = '';

        if (list.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="6" class="empty-state">No vehicles found.</td></tr>`;
            return;
        }

        list.forEach(v => {
            const tr = document.createElement('tr');
            const statusClass = v.status === 'Available' ? 'badge-success' : 'badge-danger';
            tr.innerHTML = `
                <td><strong>${v.id}</strong></td>
                <td>${v.name}</td>
                <td>${v.type}</td>
                <td>$${parseFloat(v.rentPerDay).toFixed(2)}</td>
                <td><span class="badge ${statusClass}">${v.status}</span></td>
                <td>
                    <div class="btn-group">
                        <button class="btn btn-secondary btn-sm edit-btn" data-id="${v.id}">Edit</button>
                        <button class="btn btn-danger btn-sm delete-btn" data-id="${v.id}" ${v.status === 'Rented' ? 'disabled' : ''}>Delete</button>
                    </div>
                </td>
            `;
            tableBody.appendChild(tr);
        });

        tableBody.querySelectorAll('.edit-btn').forEach(btn => {
            btn.addEventListener('click', () => editVehicle(btn.dataset.id));
        });
        tableBody.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', () => deleteVehicle(btn.dataset.id));
        });
    }

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            const filtered = allVehicles.filter(v => 
                v.id.toLowerCase().includes(query) || 
                v.name.toLowerCase().includes(query) || 
                v.type.toLowerCase().includes(query) ||
                v.status.toLowerCase().includes(query)
            );
            renderVehicles(filtered);
        });
    }

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const nameInput = document.getElementById('veh-name');
            const typeInput = document.getElementById('veh-type');
            const rateInput = document.getElementById('veh-rate');

            nameInput.classList.remove('is-invalid');
            typeInput.classList.remove('is-invalid');
            rateInput.classList.remove('is-invalid');

            let isValid = true;
            if (!nameInput.value.trim()) {
                nameInput.classList.add('is-invalid');
                isValid = false;
            }
            if (!typeInput.value) {
                typeInput.classList.add('is-invalid');
                isValid = false;
            }
            if (!rateInput.value.trim() || parseFloat(rateInput.value) <= 0) {
                rateInput.classList.add('is-invalid');
                isValid = false;
            }

            if (!isValid) return;

            const payload = {
                name: nameInput.value.trim(),
                type: typeInput.value,
                rentPerDay: parseFloat(rateInput.value)
            };

            try {
                if (editVehicleId) {
                    await apiCall(`/vehicles/${editVehicleId}`, 'PUT', payload);
                    showToast('Vehicle updated successfully');
                    resetForm();
                } else {
                    await apiCall('/vehicles', 'POST', payload);
                    showToast('Vehicle added successfully');
                    form.reset();
                }
                loadVehicles();
            } catch (err) {}
        });
    }

    function editVehicle(id) {
        const vehicle = allVehicles.find(v => v.id === id);
        if (!vehicle) return;

        editVehicleId = id;
        document.getElementById('veh-name').value = vehicle.name;
        document.getElementById('veh-type').value = vehicle.type;
        document.getElementById('veh-rate').value = vehicle.rentPerDay;

        document.getElementById('form-card-title').innerText = `Edit Vehicle: ${id}`;
        document.getElementById('btn-submit-veh').innerText = 'Update Vehicle';
        if (cancelBtn) cancelBtn.style.display = 'inline-flex';
    }

    async function deleteVehicle(id) {
        if (confirm(`Are you sure you want to delete vehicle ${id}?`)) {
            try {
                await apiCall(`/vehicles/${id}`, 'DELETE');
                showToast('Vehicle deleted successfully');
                loadVehicles();
                if (editVehicleId === id) {
                    resetForm();
                }
            } catch (err) {}
        }
    }

    function resetForm() {
        editVehicleId = null;
        if (form) form.reset();
        document.getElementById('form-card-title').innerText = 'Add Vehicle';
        document.getElementById('btn-submit-veh').innerText = 'Add Vehicle';
        if (cancelBtn) cancelBtn.style.display = 'none';
    }

    if (cancelBtn) {
        cancelBtn.addEventListener('click', resetForm);
    }

    loadVehicles();
}

/* ==========================================================================
   4. RENTAL TRANSACTION PAGE CONTROLLER (rental.html)
   ========================================================================== */
async function initRentalPage() {
    const custSelect = document.getElementById('rental-customer');
    const vehSelect = document.getElementById('rental-vehicle');
    const rentalDateInput = document.getElementById('rental-date');
    const returnDateInput = document.getElementById('rental-return-date');
    const form = document.getElementById('rental-form');

    const labelRate = document.getElementById('lbl-rate');
    const labelDays = document.getElementById('lbl-days');
    const labelTotal = document.getElementById('lbl-total');

    let availableVehicles = [];
    let selectedVehicleRate = 0;

    const today = new Date().toISOString().split('T')[0];
    if (rentalDateInput) {
        rentalDateInput.value = today;
        rentalDateInput.min = today;
    }
    if (returnDateInput) {
        returnDateInput.min = today;
    }

    async function loadFormOptions() {
        try {
            const customers = await apiCall('/customers');
            const vehicles = await apiCall('/vehicles');

            if (custSelect) {
                custSelect.innerHTML = '<option value="">-- Choose Customer --</option>';
                customers.forEach(c => {
                    const opt = document.createElement('option');
                    opt.value = c.id;
                    opt.textContent = `${c.name} (${c.id}) - ${c.phone}`;
                    custSelect.appendChild(opt);
                });
            }

            if (vehSelect) {
                vehSelect.innerHTML = '<option value="">-- Choose Vehicle --</option>';
                availableVehicles = vehicles.filter(v => v.status === 'Available');
                
                availableVehicles.forEach(v => {
                    const opt = document.createElement('option');
                    opt.value = v.id;
                    opt.textContent = `${v.name} (${v.id}) - ${v.type} | $${v.rentPerDay}/day`;
                    vehSelect.appendChild(opt);
                });
            }
        } catch (err) {
            console.error('Error loading options:', err);
        }
    }

    function updateCalculatedCost() {
        if (!vehSelect || !rentalDateInput || !returnDateInput) return;
        
        const vehId = vehSelect.value;
        const rentalDateStr = rentalDateInput.value;
        const returnDateStr = returnDateInput.value;

        if (!vehId) {
            selectedVehicleRate = 0;
            labelRate.innerText = '$0.00';
            labelDays.innerText = '0 days';
            labelTotal.innerText = '$0.00';
            return;
        }

        const vehicle = availableVehicles.find(v => v.id === vehId);
        if (vehicle) {
            selectedVehicleRate = parseFloat(vehicle.rentPerDay);
            labelRate.innerText = `$${selectedVehicleRate.toFixed(2)}`;
        }

        if (!rentalDateStr || !returnDateStr) {
            labelDays.innerText = '0 days';
            labelTotal.innerText = '$0.00';
            return;
        }

        const rentD = new Date(rentalDateStr);
        const retD = new Date(returnDateStr);

        if (retD < rentD) {
            labelDays.innerText = 'Invalid dates';
            labelTotal.innerText = '---';
            return;
        }

        const diffTime = Math.abs(retD - rentD);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 1;
        const totalCost = diffDays * selectedVehicleRate;

        labelDays.innerText = `${diffDays} day${diffDays > 1 ? 's' : ''}`;
        labelTotal.innerText = `$${totalCost.toFixed(2)}`;
    }

    if (vehSelect) vehSelect.addEventListener('change', updateCalculatedCost);
    if (rentalDateInput) {
        rentalDateInput.addEventListener('change', () => {
            if (returnDateInput) returnDateInput.min = rentalDateInput.value;
            updateCalculatedCost();
        });
    }
    if (returnDateInput) returnDateInput.addEventListener('change', updateCalculatedCost);

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            custSelect.classList.remove('is-invalid');
            vehSelect.classList.remove('is-invalid');
            rentalDateInput.classList.remove('is-invalid');
            returnDateInput.classList.remove('is-invalid');

            let isValid = true;
            if (!custSelect.value) {
                custSelect.classList.add('is-invalid');
                isValid = false;
            }
            if (!vehSelect.value) {
                vehSelect.classList.add('is-invalid');
                isValid = false;
            }
            if (!rentalDateInput.value) {
                rentalDateInput.classList.add('is-invalid');
                isValid = false;
            }
            if (!returnDateInput.value) {
                returnDateInput.classList.add('is-invalid');
                isValid = false;
            } else {
                const rentD = new Date(rentalDateInput.value);
                const retD = new Date(returnDateInput.value);
                if (retD < rentD) {
                    returnDateInput.classList.add('is-invalid');
                    isValid = false;
                }
            }

            if (!isValid) return;

            const payload = {
                customerId: custSelect.value,
                vehicleId: vehSelect.value,
                rentalDate: rentalDateInput.value
            };

            try {
                const newRental = await apiCall('/rentals', 'POST', payload);
                showToast(`Vehicle rented successfully! Record ID: ${newRental.id}`);
                
                form.reset();
                if (rentalDateInput) rentalDateInput.value = today;
                updateCalculatedCost();
                loadFormOptions();
            } catch (err) {}
        });
    }

    loadFormOptions();
}

/* ==========================================================================
   5. RETURN TRANSACTION PAGE CONTROLLER (return.html)
   ========================================================================== */
async function initReturnPage() {
    const rentalSelect = document.getElementById('return-rental');
    const returnDateInput = document.getElementById('return-date');
    const form = document.getElementById('return-form');
    
    const detCustomer = document.getElementById('det-customer');
    const detVehicle = document.getElementById('det-vehicle');
    const detRentalDate = document.getElementById('det-rental-date');
    
    const labelRate = document.getElementById('lbl-rate');
    const labelDays = document.getElementById('lbl-days');
    const labelTotal = document.getElementById('lbl-total');

    const tableBody = document.getElementById('active-rentals-table');

    let activeRentals = [];
    let selectedRental = null;

    const today = new Date().toISOString().split('T')[0];
    if (returnDateInput) returnDateInput.value = today;

    async function loadActiveRentals() {
        try {
            const rentals = await apiCall('/rentals');
            activeRentals = rentals.filter(r => !r.returnDate);
            populateSelect();
            renderActiveTable();
        } catch (err) {
            console.error('Error loading active rentals:', err);
        }
    }

    function populateSelect() {
        if (!rentalSelect) return;
        rentalSelect.innerHTML = '<option value="">-- Select Active Rental --</option>';
        activeRentals.forEach(r => {
            const opt = document.createElement('option');
            opt.value = r.id;
            opt.textContent = `${r.id} - ${r.customerName} (${r.vehicleName})`;
            rentalSelect.appendChild(opt);
        });
    }

    function renderActiveTable() {
        if (!tableBody) return;
        tableBody.innerHTML = '';

        if (activeRentals.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="6" class="empty-state">No active rentals found. All vehicles are available.</td></tr>`;
            return;
        }

        activeRentals.forEach(r => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${r.id}</strong></td>
                <td>${r.customerName} (${r.customerId})</td>
                <td>${r.vehicleName} (${r.vehicleId})</td>
                <td>${r.rentalDate}</td>
                <td>$${parseFloat(r.rentPerDay).toFixed(2)}/day</td>
                <td>
                    <button class="btn btn-primary btn-sm action-return-btn" data-id="${r.id}">Return</button>
                </td>
            `;
            tableBody.appendChild(tr);
        });

        tableBody.querySelectorAll('.action-return-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                rentalSelect.value = btn.dataset.id;
                handleRentalSelection();
                document.getElementById('return-form-card').scrollIntoView({ behavior: 'smooth' });
            });
        });
    }

    function handleRentalSelection() {
        const rentalId = rentalSelect.value;
        if (!rentalId) {
            selectedRental = null;
            clearDetails();
            return;
        }

        selectedRental = activeRentals.find(r => r.id === rentalId);
        if (selectedRental) {
            detCustomer.textContent = `${selectedRental.customerName} (${selectedRental.customerId})`;
            detVehicle.textContent = `${selectedRental.vehicleName} (${selectedRental.vehicleId})`;
            detRentalDate.textContent = selectedRental.rentalDate;
            returnDateInput.min = selectedRental.rentalDate;
            updateCostCalculation();
        }
    }

    function updateCostCalculation() {
        if (!selectedRental || !returnDateInput.value) return;

        const rentD = new Date(selectedRental.rentalDate);
        const retD = new Date(returnDateInput.value);

        if (retD < rentD) {
            labelDays.innerText = 'Invalid date';
            labelTotal.innerText = '---';
            return;
        }

        const diffTime = Math.abs(retD - rentD);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 1;
        const rate = parseFloat(selectedRental.rentPerDay);
        const total = diffDays * rate;

        labelRate.innerText = `$${rate.toFixed(2)}`;
        labelDays.innerText = `${diffDays} day${diffDays > 1 ? 's' : ''}`;
        labelTotal.innerText = `$${total.toFixed(2)}`;
    }

    function clearDetails() {
        detCustomer.textContent = '-';
        detVehicle.textContent = '-';
        detRentalDate.textContent = '-';
        labelRate.innerText = '$0.00';
        labelDays.innerText = '0 days';
        labelTotal.innerText = '$0.00';
    }

    if (rentalSelect) rentalSelect.addEventListener('change', handleRentalSelection);
    if (returnDateInput) returnDateInput.addEventListener('change', updateCostCalculation);

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            rentalSelect.classList.remove('is-invalid');
            returnDateInput.classList.remove('is-invalid');

            let isValid = true;
            if (!rentalSelect.value) {
                rentalSelect.classList.add('is-invalid');
                isValid = false;
            }
            if (!returnDateInput.value) {
                returnDateInput.classList.add('is-invalid');
                isValid = false;
            } else if (selectedRental) {
                const rentD = new Date(selectedRental.rentalDate);
                const retD = new Date(returnDateInput.value);
                if (retD < rentD) {
                    returnDateInput.classList.add('is-invalid');
                    isValid = false;
                }
            }

            if (!isValid) return;

            const payload = {
                rentalId: rentalSelect.value,
                returnDate: returnDateInput.value
            };

            try {
                const result = await apiCall('/rentals/return', 'POST', payload);
                showToast(`Vehicle returned successfully! Total Cost: $${parseFloat(result.totalAmount).toFixed(2)}`);
                
                form.reset();
                if (returnDateInput) returnDateInput.value = today;
                clearDetails();
                loadActiveRentals();
            } catch (err) {}
        });
    }

    loadActiveRentals();
}

/* ==========================================================================
   6. VIEW RENTALS & HISTORY PAGE CONTROLLER (records.html)
   ========================================================================== */
let allRecords = [];

async function initRecordsPage() {
    const tableBody = document.getElementById('records-table-body');
    const searchInput = document.getElementById('search-records');
    const statusFilter = document.getElementById('filter-status');
    const dateFrom = document.getElementById('filter-date-from');
    const dateTo = document.getElementById('filter-date-to');
    
    const countEl = document.getElementById('agg-count');
    const activeEl = document.getElementById('agg-active');
    const completedEl = document.getElementById('agg-completed');
    const revenueEl = document.getElementById('agg-revenue');

    async function loadRecords() {
        try {
            allRecords = await apiCall('/rentals');
            applyFilters();
        } catch (err) {
            console.error('Error loading records:', err);
        }
    }

    function applyFilters() {
        const query = searchInput ? searchInput.value.toLowerCase() : '';
        const status = statusFilter ? statusFilter.value : 'all';
        const fromDateStr = dateFrom ? dateFrom.value : '';
        const toDateStr = dateTo ? dateTo.value : '';

        const filtered = allRecords.filter(r => {
            const textMatch = 
                r.id.toLowerCase().includes(query) ||
                r.customerId.toLowerCase().includes(query) ||
                r.customerName.toLowerCase().includes(query) ||
                r.vehicleId.toLowerCase().includes(query) ||
                r.vehicleName.toLowerCase().includes(query);

            let statusMatch = true;
            if (status === 'active') statusMatch = !r.returnDate;
            else if (status === 'completed') statusMatch = !!r.returnDate;

            let dateMatch = true;
            if (fromDateStr) dateMatch = dateMatch && (r.rentalDate >= fromDateStr);
            if (toDateStr) dateMatch = dateMatch && (r.rentalDate <= toDateStr);

            return textMatch && statusMatch && dateMatch;
        });

        renderRecordsTable(filtered);
        calculateAggregates(filtered);
    }

    function renderRecordsTable(list) {
        if (!tableBody) return;
        tableBody.innerHTML = '';

        if (list.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="7" class="empty-state">No rental records found matching filters.</td></tr>`;
            return;
        }

        list.forEach(r => {
            const tr = document.createElement('tr');
            const statusClass = r.returnDate ? 'badge-success' : 'badge-warning';
            const statusText = r.returnDate ? 'Completed' : 'Active';
            const returnVal = r.returnDate ? r.returnDate : '-';
            const totalVal = r.totalAmount ? `$${parseFloat(r.totalAmount).toFixed(2)}` : '-';

            tr.innerHTML = `
                <td><strong>${r.id}</strong></td>
                <td>${r.customerName} <span style="font-size:0.8rem;color:var(--text-secondary);">(${r.customerId})</span></td>
                <td>${r.vehicleName} <span style="font-size:0.8rem;color:var(--text-secondary);">(${r.vehicleId})</span></td>
                <td>${r.rentalDate}</td>
                <td>${returnVal}</td>
                <td>${totalVal}</td>
                <td><span class="badge ${statusClass}">${statusText}</span></td>
            `;
            tableBody.appendChild(tr);
        });
    }

    function calculateAggregates(list) {
        let totalCount = list.length;
        let activeCount = 0;
        let completedCount = 0;
        let totalRev = 0;

        list.forEach(r => {
            if (r.returnDate) {
                completedCount++;
                totalRev += parseFloat(r.totalAmount) || 0;
            } else {
                activeCount++;
            }
        });

        if (countEl) countEl.textContent = totalCount;
        if (activeEl) activeEl.textContent = activeCount;
        if (completedEl) completedEl.textContent = completedCount;
        if (revenueEl) revenueEl.textContent = `$${totalRev.toFixed(2)}`;
    }

    if (searchInput) searchInput.addEventListener('input', applyFilters);
    if (statusFilter) statusFilter.addEventListener('change', applyFilters);
    if (dateFrom) dateFrom.addEventListener('change', applyFilters);
    if (dateTo) dateTo.addEventListener('change', applyFilters);

    const downloadBtn = document.getElementById('btn-download-csv');
    if (downloadBtn) {
        downloadBtn.addEventListener('click', () => {
            if (allRecords.length === 0) {
                showToast('No records to download', 'warning');
                return;
            }
            exportToCSV(allRecords);
        });
    }

    function exportToCSV(records) {
        const headers = ['Rental ID', 'Customer ID', 'Customer Name', 'Vehicle ID', 'Vehicle Name', 'Rental Date', 'Return Date', 'Total Amount', 'Status'];
        const rows = records.map(r => [
            r.id,
            r.customerId,
            r.customerName,
            r.vehicleId,
            r.vehicleName,
            r.rentalDate,
            r.returnDate || 'N/A',
            r.totalAmount || '0',
            r.returnDate ? 'Completed' : 'Active'
        ]);

        let csvContent = 'data:text/csv;charset=utf-8,' 
            + [headers.join(','), ...rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(','))].join('\n');

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement('a');
        link.setAttribute('href', encodedUri);
        link.setAttribute('download', 'rental_records_report.csv');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast('CSV Report downloaded successfully');
    }

    loadRecords();
}
