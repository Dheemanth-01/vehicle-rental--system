/**
 * Vehicle Rental System - Native Node.js Server
 * 
 * This server serves static frontend files and implements a simple JSON REST API
 * for managing customers, vehicles, and rentals. All data is persisted in CSV files.
 * No external frameworks (like Express or body-parser) are used.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const querystring = require('querystring');

const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');
const CUSTOMERS_FILE = path.join(DATA_DIR, 'customers.csv');
const VEHICLES_FILE = path.join(DATA_DIR, 'vehicles.csv');
const RENTALS_FILE = path.join(DATA_DIR, 'rentals.csv');

// Helper to ensure data directory and files exist
function initDatabase() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(CUSTOMERS_FILE)) {
        fs.writeFileSync(CUSTOMERS_FILE, 'id,name,phone,address\n', 'utf8');
    }
    if (!fs.existsSync(VEHICLES_FILE)) {
        fs.writeFileSync(VEHICLES_FILE, 'id,name,type,rentPerDay,status\n', 'utf8');
    }
    if (!fs.existsSync(RENTALS_FILE)) {
        fs.writeFileSync(RENTALS_FILE, 'id,customerId,vehicleId,rentalDate,returnDate,totalAmount\n', 'utf8');
    }
}

// CSV Parser Helper (Reads file and returns array of objects)
function readCSV(filePath) {
    try {
        const content = fs.readFileSync(filePath, 'utf8').trim();
        if (!content) return [];
        
        const lines = content.split(/\r?\n/);
        if (lines.length <= 1) return [];

        const headers = lines[0].split(',');
        const records = [];

        for (let i = 1; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) continue;
            
            // Basic comma parsing (handles simple CSV without complex quotes)
            const values = [];
            let currentVal = '';
            let inQuotes = false;

            for (let j = 0; j < line.length; j++) {
                const char = line[j];
                if (char === '"') {
                    inQuotes = !inQuotes;
                } else if (char === ',' && !inQuotes) {
                    values.push(currentVal.trim());
                    currentVal = '';
                } else {
                    currentVal += char;
                }
            }
            values.push(currentVal.trim());

            const record = {};
            headers.forEach((header, index) => {
                let val = values[index] !== undefined ? values[index] : '';
                // Remove outer quotes if present
                if (val.startsWith('"') && val.endsWith('"')) {
                    val = val.slice(1, -1);
                }
                record[header] = val;
            });
            records.push(record);
        }
        return records;
    } catch (error) {
        console.error(`Error reading CSV file ${filePath}:`, error);
        return [];
    }
}

// CSV Writer Helper (Writes array of objects back to file)
function writeCSV(filePath, headers, records) {
    try {
        const headerLine = headers.join(',');
        const dataLines = records.map(record => {
            return headers.map(header => {
                let val = record[header] !== undefined && record[header] !== null ? String(record[header]) : '';
                // Escape quotes and wrap in quotes if it contains commas or quotes
                if (val.includes(',') || val.includes('"') || val.includes('\n')) {
                    val = '"' + val.replace(/"/g, '""') + '"';
                }
                return val;
            }).join(',');
        });
        const content = [headerLine, ...dataLines].join('\n') + '\n';
        fs.writeFileSync(filePath, content, 'utf8');
        return true;
    } catch (error) {
        console.error(`Error writing CSV file ${filePath}:`, error);
        return false;
    }
}

// Utility to parse request body as JSON
function parseRequestBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => {
            body += chunk.toString();
        });
        req.on('end', () => {
            try {
                if (!body) {
                    resolve({});
                } else {
                    resolve(JSON.parse(body));
                }
            } catch (error) {
                reject(new Error('Invalid JSON'));
            }
        });
    });
}

// REST API Request Router
async function handleApiRequest(req, res) {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const pathname = url.pathname;
    const method = req.method;

    // Set JSON response headers
    res.setHeader('Content-Type', 'application/json');

    // CORS Headers (in case user opens files directly or from another origin)
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    try {
        // --- CUSTOMER ENDPOINTS ---
        if (pathname === '/api/customers' && method === 'GET') {
            const list = readCSV(CUSTOMERS_FILE);
            res.writeHead(200);
            res.end(JSON.stringify(list));
            return;
        }

        if (pathname === '/api/customers' && method === 'POST') {
            const data = await parseRequestBody(req);
            if (!data.name || !data.phone || !data.address) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Name, phone number, and address are required' }));
                return;
            }

            const list = readCSV(CUSTOMERS_FILE);
            // Auto generate ID (e.g., C101, C102...)
            let nextIdNum = 101;
            if (list.length > 0) {
                const maxId = Math.max(...list.map(c => parseInt(c.id.substring(1)) || 100));
                nextIdNum = maxId + 1;
            }
            const newCustomer = {
                id: `C${nextIdNum}`,
                name: data.name,
                phone: data.phone,
                address: data.address
            };
            list.push(newCustomer);
            writeCSV(CUSTOMERS_FILE, ['id', 'name', 'phone', 'address'], list);

            res.writeHead(201);
            res.end(JSON.stringify(newCustomer));
            return;
        }

        if (pathname.startsWith('/api/customers/') && method === 'PUT') {
            const customerId = pathname.split('/').pop();
            const data = await parseRequestBody(req);

            const list = readCSV(CUSTOMERS_FILE);
            const index = list.findIndex(c => c.id === customerId);
            if (index === -1) {
                res.writeHead(404);
                res.end(JSON.stringify({ error: 'Customer not found' }));
                return;
            }

            list[index].name = data.name || list[index].name;
            list[index].phone = data.phone || list[index].phone;
            list[index].address = data.address || list[index].address;

            writeCSV(CUSTOMERS_FILE, ['id', 'name', 'phone', 'address'], list);
            res.writeHead(200);
            res.end(JSON.stringify(list[index]));
            return;
        }

        if (pathname.startsWith('/api/customers/') && method === 'DELETE') {
            const customerId = pathname.split('/').pop();
            const rentals = readCSV(RENTALS_FILE);

            // Check if customer has an active rental
            const hasActiveRental = rentals.some(r => r.customerId === customerId && !r.returnDate);
            if (hasActiveRental) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Cannot delete customer. They currently have an active vehicle rental.' }));
                return;
            }

            const list = readCSV(CUSTOMERS_FILE);
            const newList = list.filter(c => c.id !== customerId);
            if (list.length === newList.length) {
                res.writeHead(404);
                res.end(JSON.stringify({ error: 'Customer not found' }));
                return;
            }

            writeCSV(CUSTOMERS_FILE, ['id', 'name', 'phone', 'address'], newList);
            res.writeHead(200);
            res.end(JSON.stringify({ message: 'Customer deleted successfully' }));
            return;
        }

        // --- VEHICLE ENDPOINTS ---
        if (pathname === '/api/vehicles' && method === 'GET') {
            const list = readCSV(VEHICLES_FILE);
            res.writeHead(200);
            res.end(JSON.stringify(list));
            return;
        }

        if (pathname === '/api/vehicles' && method === 'POST') {
            const data = await parseRequestBody(req);
            if (!data.name || !data.type || !data.rentPerDay) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Name, type, and rent per day are required' }));
                return;
            }

            const list = readCSV(VEHICLES_FILE);
            let nextIdNum = 101;
            if (list.length > 0) {
                const maxId = Math.max(...list.map(v => parseInt(v.id.substring(1)) || 100));
                nextIdNum = maxId + 1;
            }

            const newVehicle = {
                id: `V${nextIdNum}`,
                name: data.name,
                type: data.type,
                rentPerDay: parseFloat(data.rentPerDay),
                status: 'Available'
            };
            list.push(newVehicle);
            writeCSV(VEHICLES_FILE, ['id', 'name', 'type', 'rentPerDay', 'status'], list);

            res.writeHead(201);
            res.end(JSON.stringify(newVehicle));
            return;
        }

        if (pathname.startsWith('/api/vehicles/') && method === 'PUT') {
            const vehicleId = pathname.split('/').pop();
            const data = await parseRequestBody(req);

            const list = readCSV(VEHICLES_FILE);
            const index = list.findIndex(v => v.id === vehicleId);
            if (index === -1) {
                res.writeHead(404);
                res.end(JSON.stringify({ error: 'Vehicle not found' }));
                return;
            }

            // Don't allow changing status here to prevent status bugs
            list[index].name = data.name || list[index].name;
            list[index].type = data.type || list[index].type;
            list[index].rentPerDay = data.rentPerDay !== undefined ? parseFloat(data.rentPerDay) : list[index].rentPerDay;

            writeCSV(VEHICLES_FILE, ['id', 'name', 'type', 'rentPerDay', 'status'], list);
            res.writeHead(200);
            res.end(JSON.stringify(list[index]));
            return;
        }

        if (pathname.startsWith('/api/vehicles/') && method === 'DELETE') {
            const vehicleId = pathname.split('/').pop();
            const list = readCSV(VEHICLES_FILE);
            const vehicle = list.find(v => v.id === vehicleId);
            if (!vehicle) {
                res.writeHead(404);
                res.end(JSON.stringify({ error: 'Vehicle not found' }));
                return;
            }

            if (vehicle.status === 'Rented') {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Cannot delete vehicle. It is currently rented.' }));
                return;
            }

            const newList = list.filter(v => v.id !== vehicleId);
            writeCSV(VEHICLES_FILE, ['id', 'name', 'type', 'rentPerDay', 'status'], newList);
            res.writeHead(200);
            res.end(JSON.stringify({ message: 'Vehicle deleted successfully' }));
            return;
        }

        // --- RENTAL ENDPOINTS ---
        if (pathname === '/api/rentals' && method === 'GET') {
            const rentals = readCSV(RENTALS_FILE);
            const customers = readCSV(CUSTOMERS_FILE);
            const vehicles = readCSV(VEHICLES_FILE);

            // Populate rental objects with Customer Name and Vehicle Name for easier UI rendering
            const enrichedRentals = rentals.map(r => {
                const customer = customers.find(c => c.id === r.customerId);
                const vehicle = vehicles.find(v => v.id === r.vehicleId);
                return {
                    ...r,
                    customerName: customer ? customer.name : 'Unknown Customer',
                    vehicleName: vehicle ? vehicle.name : 'Unknown Vehicle',
                    vehicleType: vehicle ? vehicle.type : 'N/A',
                    rentPerDay: vehicle ? vehicle.rentPerDay : 0
                };
            });

            res.writeHead(200);
            res.end(JSON.stringify(enrichedRentals));
            return;
        }

        if (pathname === '/api/rentals' && method === 'POST') {
            const data = await parseRequestBody(req);
            const { customerId, vehicleId, rentalDate } = data;

            if (!customerId || !vehicleId || !rentalDate) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Customer ID, Vehicle ID, and Rental Date are required' }));
                return;
            }

            // Check if vehicle exists and is available
            const vehicles = readCSV(VEHICLES_FILE);
            const vehicleIndex = vehicles.findIndex(v => v.id === vehicleId);
            if (vehicleIndex === -1) {
                res.writeHead(404);
                res.end(JSON.stringify({ error: 'Vehicle not found' }));
                return;
            }

            if (vehicles[vehicleIndex].status !== 'Available') {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Vehicle is already rented or unavailable' }));
                return;
            }

            // Check if customer exists
            const customers = readCSV(CUSTOMERS_FILE);
            const customerExists = customers.some(c => c.id === customerId);
            if (!customerExists) {
                res.writeHead(404);
                res.end(JSON.stringify({ error: 'Customer not found' }));
                return;
            }

            // Update Vehicle Status
            vehicles[vehicleIndex].status = 'Rented';
            writeCSV(VEHICLES_FILE, ['id', 'name', 'type', 'rentPerDay', 'status'], vehicles);

            // Add Rental Record
            const rentals = readCSV(RENTALS_FILE);
            let nextIdNum = 101;
            if (rentals.length > 0) {
                const maxId = Math.max(...rentals.map(r => parseInt(r.id.substring(1)) || 100));
                nextIdNum = maxId + 1;
            }

            const newRental = {
                id: `R${nextIdNum}`,
                customerId: customerId,
                vehicleId: vehicleId,
                rentalDate: rentalDate,
                returnDate: '',
                totalAmount: ''
            };
            rentals.push(newRental);
            writeCSV(RENTALS_FILE, ['id', 'customerId', 'vehicleId', 'rentalDate', 'returnDate', 'totalAmount'], rentals);

            res.writeHead(201);
            res.end(JSON.stringify(newRental));
            return;
        }

        if (pathname === '/api/rentals/return' && method === 'POST') {
            const data = await parseRequestBody(req);
            const { rentalId, returnDate } = data;

            if (!rentalId || !returnDate) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Rental ID and Return Date are required' }));
                return;
            }

            const rentals = readCSV(RENTALS_FILE);
            const rentalIndex = rentals.findIndex(r => r.id === rentalId);
            if (rentalIndex === -1) {
                res.writeHead(404);
                res.end(JSON.stringify({ error: 'Rental record not found' }));
                return;
            }

            const rental = rentals[rentalIndex];
            if (rental.returnDate) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Vehicle has already been returned' }));
                return;
            }

            // Validate that returnDate >= rentalDate
            const rDate = new Date(rental.rentalDate);
            const retDate = new Date(returnDate);
            if (retDate < rDate) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Return date cannot be earlier than rental date' }));
                return;
            }

            // Find vehicle to update status and get rate
            const vehicles = readCSV(VEHICLES_FILE);
            const vehicleIndex = vehicles.findIndex(v => v.id === rental.vehicleId);
            if (vehicleIndex === -1) {
                res.writeHead(404);
                res.end(JSON.stringify({ error: 'Vehicle not found for this rental' }));
                return;
            }

            const rentPerDay = parseFloat(vehicles[vehicleIndex].rentPerDay);

            // Calculate cost: (returnDate - rentalDate) in days
            // Ensure minimum of 1 day is charged
            const diffTime = Math.abs(retDate - rDate);
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 1;
            const totalAmount = diffDays * rentPerDay;

            // Update rental record
            rental.returnDate = returnDate;
            rental.totalAmount = totalAmount;
            writeCSV(RENTALS_FILE, ['id', 'customerId', 'vehicleId', 'rentalDate', 'returnDate', 'totalAmount'], rentals);

            // Make vehicle Available again
            vehicles[vehicleIndex].status = 'Available';
            writeCSV(VEHICLES_FILE, ['id', 'name', 'type', 'rentPerDay', 'status'], vehicles);

            res.writeHead(200);
            res.end(JSON.stringify({
                ...rental,
                diffDays,
                rentPerDay,
                vehicleName: vehicles[vehicleIndex].name
            }));
            return;
        }

        // Catch-all API 404
        res.writeHead(404);
        res.end(JSON.stringify({ error: 'API Endpoint not found' }));

    } catch (err) {
        console.error('Server error processing API:', err);
        res.writeHead(500);
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
    }
}

// Static File Server
function serveStaticFile(req, res) {
    const url = new URL(req.url, `http://${req.headers.host}`);
    let filePath = url.pathname;

    // Map root to index.html
    if (filePath === '/') {
        filePath = '/index.html';
    }

    // Secure path traversal
    const safePath = path.normalize(filePath).replace(/^(\.\.[\/\\])+/, '');
    const fullPath = path.join(__dirname, safePath);

    // Read MIME type
    const ext = path.extname(fullPath).toLowerCase();
    const mimeTypes = {
        '.html': 'text/html',
        '.css': 'text/css',
        '.js': 'application/javascript',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon'
    };

    const contentType = mimeTypes[ext] || 'application/octet-stream';

    fs.stat(fullPath, (err, stats) => {
        if (err || !stats.isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/html' });
            res.end('<h1>404 Not Found</h1><p>The requested file could not be found.</p>');
            return;
        }

        res.writeHead(200, { 'Content-Type': contentType });
        const stream = fs.createReadStream(fullPath);
        stream.pipe(res);
    });
}

// Initialize server
initDatabase();

const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api')) {
        handleApiRequest(req, res);
    } else {
        serveStaticFile(req, res);
    }
});

server.listen(PORT, () => {
    console.log(`========================================================`);
    console.log(`   Vehicle Rental System DBMS Mini Project Backend      `);
    console.log(`========================================================`);
    console.log(` Server successfully started and running at:`);
    console.log(` 👉 http://localhost:${PORT}`);
    console.log(` CSV Database folder: ${DATA_DIR}`);
    console.log(` Press Ctrl+C to terminate server.`);
    console.log(`========================================================`);
});
