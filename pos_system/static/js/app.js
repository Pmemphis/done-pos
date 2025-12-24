// app.js - Modified for Django Backend (No Firestore)

// Global variables to store data fetched from backend
let products = [];
let cart = []; // Cart will be managed client-side for current session, then sent to backend on checkout
let orders = [];
let suppliers = [];
let categories = [];
let heldOrders = []; // Array to store held orders
let currentUserRole = null; // Will be set after login
let currentUsername = null; // Will be set after login
let selectedPaymentMethod = 'Cash'; // Default payment method

const TAX_RATE = 0.00; // 5% tax example

// Polling interval for real-time-like updates
const POLLING_INTERVAL = 3000; // Poll every 3 seconds for tables, reservations, delivery orders.

// --- DEBUG FLAG FOR REDIRECTS ---
// Set to true to prevent actual redirects and instead show alerts for debugging redirect logic.
// Set to false for normal operation.
const DEBUG_REDIRECTS = false;

// --- UI Customization Settings ---
/**
 * @typedef {object} UISettings
 * @property {string} theme - 'light' or 'dark'
 * @property {string} fontSize - 'small' or 'medium' or 'large'
 * @property {string} accentColor - Hex color code, e.g., '#4CAF50'
 */

/** @type {UISettings} */
const DEFAULT_UI_SETTINGS = {
    theme: 'light',
    fontSize: 'medium',
    accentColor: '#4CAF50' // Default green
};

// --- Helper Functions for API Calls ---

// Function to get CSRF token from cookies
function getCookie(name) {
    let cookieValue = null;
    if (document.cookie && document.cookie !== '') {
        const cookies = document.cookie.split(';');
        for (let i = 0; i < cookies.length; i++) {
            const cookie = cookies[i].trim();
            // Does this cookie string begin with the name we want?
            if (cookie.startsWith(name + '=')) {
                cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
                break;
            }
        }
    }
    return cookieValue;
}
const csrftoken = getCookie('csrftoken');

// Generic API caller
async function apiCall(url, method = 'GET', data = null) {
    const headers = {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrftoken, // Include CSRF token for safe methods (POST, PUT, DELETE)
    };

    const options = {
        method: method,
        headers: headers,
    };

    if (data) {
        options.body = JSON.stringify(data);
    }

    try {
        const response = await fetch(url, options);
        if (!response.ok) {
            const errorText = await response.text(); // Get raw response text
            console.error(`API_CALL_ERROR: ${method} ${url} failed with status ${response.status}. Raw response:`, errorText);
            try {
                const errorData = JSON.parse(errorText); // Try parsing as JSON
                throw new Error(errorData.detail || `HTTP error! Status: ${response.status}`);
            } catch (jsonError) {
                // If it's not JSON, throw an error with the raw text
                throw new Error(`HTTP error! Status: ${response.status}. Response was not JSON: ${errorText.substring(0, 200)}...`);
            }
        }
        // For successful DELETE, response might be empty
        if (response.status === 204 || response.headers.get('content-type')?.includes('application/json') === false) {
             return {}; // Return empty object for no content responses
        }
        
        const jsonResponse = await response.json();

        // Check if the response is a paginated object and return the 'results' array
        if (jsonResponse && typeof jsonResponse === 'object' && 'results' in jsonResponse && Array.isArray(jsonResponse.results)) {
            return jsonResponse.results;
        }
        
        // Otherwise, return the full JSON response
        return jsonResponse;

    } catch (error) {
        console.error("API call failed:", error);
        throw error; // Re-throw to be caught by specific functions
    }
}

// --- Auth Functions ---
async function loginUser(e) {
    e.preventDefault();
    const usernameInput = document.getElementById("username").value.trim();
    const passwordInput = document.getElementById("password").value.trim();
    const messageEl = document.getElementById("message");
    messageEl.textContent = "";

    console.log("LOGIN: Attempting login for user:", usernameInput);

    try {
        const data = await apiCall('/api/auth/login/', 'POST', { username: usernameInput, password: passwordInput });
        currentUserRole = data.role;
        currentUsername = data.username;

        console.log("LOGIN: Login successful. User Role:", currentUserRole, "Username:", currentUsername); 
        if (currentUserRole === 'admin') {
            console.log("LOGIN: Redirecting admin to /");
            if (DEBUG_REDIRECTS) {
                alert("DEBUG: Login successful. Intended redirect for admin: /");
            } else {
                window.location.href = "/"; // Redirect to admin dashboard (index.html)
            }
        } else if (currentUserRole === 'cashier') {
            console.log("LOGIN: Redirecting cashier to /cashier/");
            if (DEBUG_REDIRECTS) {
                alert("DEBUG: Login successful. Intended redirect for cashier: /cashier/");
            } else {
                window.location.href = "/cashier/"; // Redirect to cashier dashboard
            }
        } else {
            console.warn("LOGIN: successful but unknown role:", currentUserRole, "Redirecting to login."); 
            if (DEBUG_REDIRECTS) {
                alert("DEBUG: Login successful. Unknown role. Intended redirect: /login/");
            } else {
                window.location.href = "/login/";
            }
        }
    } catch (error) {
        messageEl.textContent = error.message || "Login failed.";
        console.error("LOGIN: Login attempt failed:", error); 
    }
}

async function registerUser(e) {
    e.preventDefault();

    const username = document.getElementById("newUsername").value.trim();
    const password = document.getElementById("newPassword").value.trim();
    const confirmPassword = document.getElementById("confirmPassword").value.trim();
    const userRole = document.getElementById("userRole").value; // Get selected role
    const email = document.getElementById("newEmail").value.trim(); // Get email input value
    const messageEl = document.getElementById("registerMessage");

    messageEl.textContent = "";

    if (password !== confirmPassword) {
        alert("Passwords do not match.");
        return;
    }

    console.log("REGISTER: Attempting registration for user:", username, "with role:", userRole);

    try {
        await apiCall('/api/auth/register/', 'POST', { username: username, password: password, email: email, role: userRole });
        alert("Registration successful! Redirecting to login...");
        setTimeout(() => {
            if (DEBUG_REDIRECTS) {
                alert("DEBUG: Registration successful. Intended redirect: /login/");
            } else {
                window.location.href = "/login/";
            }
        }, 2000);
    } catch (error) {
        alert("Registration failed: " + (error.message || error));
        console.error("REGISTER: Registration failed:", error); 
    }
}


async function logout() {
    if (!confirm("Are you sure you want to logout?")) {
        return;
    }
    console.log("LOGOUT: Attempting logout.");
    try {
        await apiCall('/api/auth/logout/', 'POST');
        currentUserRole = null;
        currentUsername = null;
        cart = []; // Clear client-side cart on logout
        console.log("LOGOUT: Logout successful. Redirecting to /login/");
        if (DEBUG_REDIRECTS) {
            alert("DEBUG: Logout successful. Intended redirect: /login/");
        } else {
                window.location.href = "/login/";
            }
    } catch (error) {
        console.error("LOGOUT: Logout failed:", error);
        alert("Logout failed. Please try again.");
    }
}

// --- Data Fetching & Rendering Functions ---

// Function to update the displayed user info in the sidebar
function updateLoggedInUserInfo() {
    const adminUsernameEl = document.getElementById('logged-in-username');
    const adminUserRoleEl = document.getElementById('logged-in-user-role');
    const adminAvatarEl = document.querySelector('#logged-in-user-profile .avatar');

    const cashierUsernameEl = document.getElementById('logged-in-username-cashier');
    const cashierUserRoleEl = document.getElementById('logged-in-user-role-cashier');
    const cashierAvatarEl = document.querySelector('#logged-in-user-profile-cashier .avatar');

    if (currentUsername && currentUserRole) {
        // For Admin Sidebar
        if (adminUsernameEl) adminUsernameEl.textContent = currentUsername;
        if (adminUserRoleEl) adminUserRoleEl.textContent = currentUserRole.charAt(0).toUpperCase() + currentUserRole.slice(1);
        if (adminAvatarEl) adminAvatarEl.textContent = currentUsername.charAt(0).toUpperCase();

        // For Cashier Sidebar
        if (cashierUsernameEl) cashierUsernameEl.textContent = currentUsername;
        if (cashierUserRoleEl) cashierUserRoleEl.textContent = currentUserRole.charAt(0).toUpperCase() + currentUserRole.slice(1);
        if (cashierAvatarEl) cashierAvatarEl.textContent = currentUsername.charAt(0).toUpperCase();

    } else {
        // Reset or hide if no user is logged in (should be redirected to login page)
        if (adminUsernameEl) adminUsernameEl.textContent = 'Guest';
        if (adminUserRoleEl) adminUserRoleEl.textContent = '';
        if (adminAvatarEl) adminAvatarEl.textContent = 'G';

        if (cashierUsernameEl) cashierUsernameEl.textContent = 'Guest';
        if (cashierUserRoleEl) cashierUserRoleEl.textContent = '';
        if (cashierAvatarEl) cashierAvatarEl.textContent = 'G';
    }
}

// Flag to prevent checkAuthAndLoadData from running multiple times on a single page load
// This flag is crucial. It should be global and persist across script executions on the same page.
// However, a full page reload will reset it.
let authCheckCompletedForPage = false;

// Fetch user info on page load to determine role and redirect if necessary
async function checkAuthAndLoadData() {
    console.log("AUTH_CHECK: checkAuthAndLoadData called. authCheckCompletedForPage:", authCheckCompletedForPage);

    // Prevent multiple executions on the same page load
    if (authCheckCompletedForPage) {
        console.log("AUTH_CHECK: Auth check already completed for this page load, skipping further execution.");
        return;
    }

    try {
        console.log("AUTH_CHECK: Attempting to fetch user info from /api/users/user_info/");
        const userInfo = await apiCall('/api/users/user_info/');
        
        console.log("AUTH_CHECK: User Info from backend:", userInfo); 
        
        currentUserRole = userInfo.role;
        currentUsername = userInfo.username;
        
        console.log("AUTH_CHECK: Extracted Role:", currentUserRole, "Extracted Username:", currentUsername);

        updateLoggedInUserInfo();

        const currentPath = window.location.pathname;
        console.log("AUTH_CHECK: Current path:", currentPath);

        // Determine target path based on role
        let targetPath = null;

        if (currentUserRole === 'admin') {
            console.log("AUTH_CHECK: User is admin.");
            // If admin is on login/register page, redirect to admin dashboard
            if (currentPath.includes('/login/') || currentPath.includes('/register/')) {
                targetPath = "/";
                console.log("AUTH_CHECK: Admin on auth page, setting targetPath to /");
            } 
            // If admin is on cashier path, redirect to admin dashboard
            else if (currentPath.includes('/cashier/')) {
                targetPath = "/";
                console.log("AUTH_CHECK: Admin on cashier path, setting targetPath to /");
            }
            // If admin is already on admin dashboard or root, no redirect needed
            // else { targetPath remains null }
        } else if (currentUserRole === 'cashier') {
            console.log("AUTH_CHECK: User is cashier.");
            // If cashier is on login/register page, redirect to cashier dashboard
            if (currentPath.includes('/login/') || currentPath.includes('/register/')) {
                targetPath = "/cashier/";
                console.log("AUTH_CHECK: Cashier on auth page, setting targetPath to /cashier/");
            }
            // If cashier is not on cashier path, redirect to cashier dashboard
            else if (!currentPath.includes('/cashier/')) {
                targetPath = "/cashier/";
                console.log("AUTH_CHECK: Cashier not on /cashier/ path, setting targetPath to /cashier/");
            }
            // If cashier is already on cashier path, no redirect needed
            // else { targetPath remains null }
        } else {
            console.log("AUTH_CHECK: User role is not admin/cashier or unauthenticated.");
            // User is not admin/cashier or role is undefined/null (e.g., unauthenticated)
            // If not on login/register page, redirect to login
            if (!(currentPath.includes('/login/') || currentPath.includes('/register/'))) {
                targetPath = "/login/";
                console.log("AUTH_CHECK: Unauthenticated user not on auth page, setting targetPath to /login/");
            }
            // If already on login/register page, no redirect needed
            // else { targetPath remains null }
        }

        // Perform redirect if a targetPath is determined AND it's different from currentPath
        if (targetPath && targetPath !== currentPath) {
            console.log(`AUTH_CHECK: Initiating redirect from ${currentPath} to ${targetPath} due to role: ${currentUserRole}`);
            authCheckCompletedForPage = true; // Mark as completed BEFORE redirect
            if (DEBUG_REDIRECTS) {
                alert(`DEBUG: Auth check detected need to redirect from ${currentPath} to ${targetPath} for role ${currentUserRole}.`);
            } else {
                window.location.href = targetPath;
            }
            return; // Stop further execution on this script instance
        } else if (targetPath === currentPath) {
            console.log(`AUTH_CHECK: User is on correct path (${currentPath}) for role (${currentUserRole}). No redirect needed.`);
        } else {
            console.log("AUTH_CHECK: No targetPath determined or currentPath is already correct.");
        }

        // If no redirect was performed, or if already on the correct page, proceed with loading data
        authCheckCompletedForPage = true; // Mark auth check as completed for this page load
        console.log("AUTH_CHECK: Auth check completed, proceeding with data load.");


        if (currentUserRole === 'admin' && (currentPath === '/' || currentPath.includes('index.html') || currentPath.startsWith('/sales/') || currentPath.startsWith('/products/') || currentPath.startsWith('/inventory/') || currentPath.startsWith('/suppliers/') || currentPath.startsWith('/categories/') || currentPath.startsWith('/orders/') || currentPath.startsWith('/reports/'))) {
            console.log("AUTH_CHECK: Admin on admin dashboard path. Loading initial data.");
            await loadInitialData();
            // Call fetchDashboardData here for the admin dashboard
            if (currentPath === '/' || currentPath.includes('index.html')) {
                fetchDashboardData(); 
            }
            let initialAdminTab = 'dashboard';
            // Determine initial tab based on current path, or default to dashboard
            if (currentPath.includes('/sales')) {
                initialAdminTab = 'sales';
            } else if (currentPath.includes('/products')) {
                initialAdminTab = 'products';
            } else if (currentPath.includes('/inventory')) {
                initialAdminTab = 'inventory';
            } else if (currentPath.includes('/suppliers')) {
                initialAdminTab = 'suppliers';
            } else if (currentPath.includes('/categories')) {
                initialAdminTab = 'categories';
            } else if (currentPath.includes('/orders')) {
                initialAdminTab = 'orders';
            } else if (currentPath.includes('/reports')) {
                initialAdminTab = 'reports';
            }
            showPage(initialAdminTab);
        } else if (currentUserRole === 'cashier' && currentPath.includes('/cashier/')) {
            console.log("AUTH_CHECK: Cashier on cashier dashboard path. Loading initial data.");
            await loadInitialData();
            showCashierPage('sales-section-cashier');
        } else {
            console.log("AUTH_CHECK: No specific data loading needed for this page/role combination after auth check.");
        }

    } catch (error) {
        console.warn("AUTH_CHECK: Auth check failed or session expired, redirecting to login:", error);
        currentUserRole = null;
        cart = [];
        updateLoggedInUserInfo();
        const currentPath = window.location.pathname;
        // Only redirect if not already on login/register page
        if (!(currentPath.includes('/login/') || currentPath.includes('/register/'))) {
            console.log("AUTH_CHECK: Redirecting to /login/ due to auth check failure.");
            authCheckCompletedForPage = true; // Mark as completed even on error to prevent re-attempts
            if (DEBUG_REDIRECTS) {
                alert(`DEBUG: Auth check failed. Intended redirect to /login/ from ${currentPath}. Error: ${error.message}`);
            } else {
                window.location.href = "/login/";
            }
        } else {
            console.log("AUTH_CHECK: Already on login/register page after auth check failure. No further redirect.");
            authCheckCompletedForPage = true; // Mark as completed
        }
    }
}


async function loadInitialData() {
    console.log("LOAD_DATA: loadInitialData called.");
    try {
        products = await apiCall('/api/products/');
        categories = await apiCall('/api/categories/');
        suppliers = await apiCall('/api/suppliers/');
        orders = await apiCall('/api/orders/'); // Load all orders
        heldOrders = await apiCall('/api/held-orders/'); // NEW: Load held orders
        console.log("LOAD_DATA: Initial data loaded:", { products, categories, suppliers, orders, heldOrders });
    } catch (error) {
        console.error("LOAD_DATA: Failed to load initial data:", error);
    }
}


function formatCurrency(amount) {
    const numericAmount = parseFloat(amount);
    return isNaN(numericAmount) ? '0.00' : `KSh ${numericAmount.toFixed(2)}`;
}

// Admin Page Navigation and Page Display
function showPage(pageId) {
    console.log(`NAV: showPage('${pageId}') called.`);
    const sections = document.querySelectorAll('main section');
    sections.forEach(section => {
        section.style.display = 'none';
    });

    const activeSection = document.getElementById(pageId);
    if (activeSection) {
        activeSection.style.display = 'block';
    } else {
        console.warn(`NAV: Section '${pageId}' not found in HTML.`);
    }

    setActiveSidebarLink(pageId, 'admin');

    switch (pageId) {
        case 'dashboard':
            fetchDashboardData(); // Call fetchDashboardData here
            break;
        case 'sales':
            loadCategoriesForSales(true);
            loadProductsForSale(true, currentCategory, '');
            updateCartDisplay(true);
            break;
        case 'products':
            renderProductList();
            break;
        case 'inventory':
            renderInventory();
            break;
        case 'suppliers':
            renderSupplierList();
            break;
        case 'categories':
            renderCategoryList();
            break;
        case 'orders':
            renderOrderHistory();
            break;
        case 'reports':
            renderReports();
            break;
    }
}

// Cashier Page Navigation and Page Display
function showCashierPage(pageId) {
    console.log(`NAV: showCashierPage('${pageId}') called.`);
    const sections = document.querySelectorAll('.cashier-main-content .cashier-content-section');
    sections.forEach(section => {
        section.style.display = 'none';
    });

    const activeSection = document.getElementById(pageId);
    if (activeSection) {
        activeSection.style.display = 'block';
    } else {
        console.warn(`NAV: Cashier Section '${pageId}' not found in HTML.`);
    }

    setActiveSidebarLink(pageId, 'cashier');

    // Clear any existing polling intervals for other sections
    if (window.tablePollingInterval) clearInterval(window.tablePollingInterval);
    if (window.reservationPollingInterval) clearInterval(window.reservationPollingInterval);
    if (window.deliveryPollingInterval) clearInterval(window.deliveryPollingInterval);
    if (window.heldOrderPollingInterval) clearInterval(window.heldOrderPollingInterval); // Clear held order polling

    switch (pageId) {
        case 'sales-section-cashier':
            loadCategoriesForCashier();
            loadProductsForSale(false, currentCategory, productSearchInputCashier?.value || '');
            updateCartDisplay(false);
            document.getElementById('print-receipt-btn-cashier').style.display = 'none';
            break;
        case 'table-services-section':
            renderTables();
            break;
        case 'reservation-section':
            renderReservations();
            break;
        case 'delivery-section':
            renderDeliveryOrders();
            loadDeliveryProductSelection();
            break;
        case 'held-orders-section': // Held Orders section
            renderHeldOrders();
            break;
        case 'accounting-section':
            renderAccountingSummary();
            break;
        case 'settings-section':
            loadUISettings();
            break;
    }
}


function setActiveSidebarLink(pageId, role) {
    let links;
    if (role === 'admin') {
        links = document.querySelectorAll('#sidebar .sidebar-menu a');
    } else if (role === 'cashier') {
        links = document.querySelectorAll('.cashier-sidebar .sidebar-menu a');
    } else {
        return;
    }

    links.forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('onclick') && link.getAttribute('onclick').includes(`showPage('${pageId}')`)) {
            link.classList.add('active');
        } else if (link.getAttribute('onclick') && link.getAttribute('onclick').includes(`showCashierPage('${pageId}')`)) {
            link.classList.add('active');
        }
    });
    if (role === 'admin') {
        const mainHeaderTitle = document.querySelector('.main-header h2');
        if (mainHeaderTitle) {
            let titleText = pageId.replace('-section', '').charAt(0).toUpperCase() + pageId.replace('-section', '').slice(1);
            if (pageId === 'sales') titleText = 'Sales';
            else if (pageId === 'sales-section-cashier') titleText = 'Menu';
            mainHeaderTitle.textContent = titleText;
        }
    }
}

// --- Dashboard Data Fetching (Admin) ---
async function fetchDashboardData() {
    console.log("DASHBOARD: Fetching dashboard data.");
    try {
        const data = await apiCall('/api/dashboard-stats/');
        document.getElementById('total-revenue-card').textContent = formatCurrency(data.total_revenue);
        document.getElementById('total-orders-card').textContent = data.total_orders;
        document.getElementById('total-products-card').textContent = data.total_products;
        document.getElementById('low-stock-items-card').textContent = data.low_stock_items;

        const recentOrdersBody = document.getElementById('recent-orders-body');
        if (recentOrdersBody) {
            recentOrdersBody.innerHTML = '';
            if (data.recent_orders && data.recent_orders.length > 0) {
                data.recent_orders.forEach(order => {
                    const row = recentOrdersBody.insertRow();
                    row.innerHTML = `
                        <td class="p-3 border border-gray-200 text-sm text-gray-700">${order.id}</td>
                        <td class="p-3 border border-gray-200 text-sm text-gray-700">${order.customer_name || 'N/A'}</td>
                        <td class="p-3 border border-gray-200 text-sm text-gray-700">${formatCurrency(order.total_amount)}</td>
                        <td class="p-3 border border-gray-200 text-sm text-gray-700">${new Date(order.order_date).toLocaleString()}</td>
                    `;
                });
            } else {
                const row = recentOrdersBody.insertRow();
                const cell = row.insertCell();
                cell.colSpan = 4;
                cell.textContent = "No recent orders to display.";
                cell.className = "p-3 text-center text-gray-500";
            }
        }
        console.log("DASHBOARD: Dashboard data updated successfully.");
    } catch (error) {
        console.error("DASHBOARD: Failed to fetch dashboard data:", error);
        // Optionally display an error message on the dashboard cards
        document.getElementById('total-revenue-card').textContent = "Error";
        document.getElementById('total-orders-card').textContent = "Error";
        document.getElementById('total-products-card').textContent = "Error";
        document.getElementById('low-stock-items-card').textContent = "Error";
        if (document.getElementById('recent-orders-body')) {
            document.getElementById('recent-orders-body').innerHTML = '<tr><td colspan="4" class="p-3 text-center text-red-500">Failed to load recent orders.</td></tr>';
        }
    }
}


// --- Product Management (Admin) ---
async function renderProductList() {
    // Corrected selector: Directly target the tbody by its ID
    const listTableBody = document.getElementById("product-list-view"); 
    if (!listTableBody) {
        console.error("RENDER_PRODUCT_LIST: Target tbody #product-list-view not found.");
        return;
    }

    listTableBody.innerHTML = "";

    try {
        // Explicitly re-fetch products before rendering
        products = await apiCall('/api/products/');
        console.log("RENDER_PRODUCT_LIST: Fetched products for rendering:", products);
        console.log("RENDER_PRODUCT_LIST: Number of products to render:", products.length);
    }
    catch (error) {
        console.error("PRODUCT_MGMT: Failed to fetch products for rendering:", error);
        listTableBody.innerHTML = '<tr><td colspan="5" style="color: red; text-align: center;">Failed to load products.</td></tr>';
        return;
    }


    if (products.length === 0) {
        const row = listTableBody.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 5;
        cell.textContent = "No products added yet.";
        cell.style.textAlign = "center";
        return;
    }

    products.forEach((p) => {
        const row = listTableBody.insertRow();
        row.innerHTML = `
            <td>${p.name}</td>
            <td>${p.category_name || 'Uncategorized'}</td>
            <td>${formatCurrency(p.price)}</td>
            <td>${p.stock}</td>
            <td>
                <button onclick="editProduct(${p.id})">Edit</button>
                <button onclick="deleteProduct(${p.id})" class="delete-btn">Delete</button>
            </td>
        `;
    });
    console.log("RENDER_PRODUCT_LIST: Products rendered successfully.");
}

async function addProduct(e) {
    e.preventDefault();

    const nameInput = document.getElementById("product-name");
    const categoryInput = document.getElementById("product-category");
    const priceInput = document.getElementById("product-price");
    const stockInput = document.getElementById("product-stock");

    const name = nameInput.value.trim();
    const categoryName = categoryInput.value.trim();
    const price = parseFloat(priceInput.value);
    const stock = parseInt(stockInput.value);

    if (!name || isNaN(price) || isNaN(stock) || price <= 0 || stock < 0) {
        alert("Please enter valid product name, a positive price, and non-negative stock.");
        return;
    }

    let categoryId = null;
    try {
        const existingCategory = categories.find(cat => cat.name.toLowerCase() === categoryName.toLowerCase());
        if (existingCategory) {
            categoryId = existingCategory.id;
        } else {
            const newCat = await apiCall('/api/categories/', 'POST', { name: categoryName });
            categories.push(newCat);
            categoryId = newCat.id;
        }
    } catch (error) {
        alert("Failed to find/create category: " + (error.message || error));
        return;
    }

    try {
        const newProduct = await apiCall('/api/products/', 'POST', {
            name: name,
            category: categoryId,
            price: price,
            stock: stock,
            image: "https://placehold.co/120x120/E0E0E0/333333?text=Product"
        });
        // After successful add, refresh the global products array from backend
        products = await apiCall('/api/products/'); 
        alert('Product added successfully!');
        renderProductList();
        loadProductsForSale(true, currentCategory, '');
        loadProductsForSale(false, currentCategory, productSearchInputCashier?.value || '');
        renderInventory();
        loadCategoriesForSales(true);
        loadCategoriesForCashier();
        fetchDashboardData(); 
        nameInput.value = "";
        categoryInput.value = "";
        priceInput.value = "";
        stockInput.value = "";
    } catch (error) {
        alert("Failed to add product: " + (error.message || error));
    }
}


async function editProduct(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    const newName = prompt("Enter new name for " + product.name + ":", product.name);
    if (newName === null || newName.trim() === "") return;

    if (products.some(p => p.id !== productId && p.name.toLowerCase() === newName.trim().toLowerCase())) {
        alert("A product with this new name already exists.");
        return;
    }

    const newPrice = parseFloat(prompt("Enter new price for " + product.name + ":", product.price));
    if (isNaN(newPrice) || newPrice <= 0) {
        alert("Invalid price.");
        return;
    }

    const newStock = parseInt(prompt("Enter new stock for " + product.name + ":", product.stock));
    if (isNaN(newStock) || newStock < 0) {
        alert("Invalid stock.");
        return;
    }

    const newCategoryName = prompt("Enter new category for " + product.name + ":", product.category_name || 'Uncategorized');
    if (newCategoryName === null) return;

    let categoryId = null;
    try {
        const existingCategory = categories.find(cat => cat.name.toLowerCase() === newCategoryName.toLowerCase());
        if (existingCategory) {
            categoryId = existingCategory.id;
        } else {
            const newCat = await apiCall('/api/categories/', 'POST', { name: newCategoryName });
            categories.push(newCat);
            categoryId = newCat.id;
        }
    } catch (error) {
        alert("Failed to create new category for product update: " + (error.message || error));
        return;
    }

    const newImage = "https://placehold.co/120x120/E0E0E0/333333?text=Product";

    try {
        await apiCall(`/api/products/${productId}/`, 'PUT', {
            name: newName.trim(),
            category: categoryId,
            price: parseFloat(newPrice.toFixed(2)),
            stock: newStock,
            image: newImage
        });
        // After successful update, refresh the global products array from backend
        products = await apiCall('/api/products/'); 

        alert('Product updated successfully!');
        renderProductList();
        loadProductsForSale(true, currentCategory, '');
        loadProductsForSale(false, currentCategory, productSearchInputCashier?.value || '');
        renderInventory();
        loadCategoriesForSales(true);
        loadCategoriesForCashier();
        fetchDashboardData(); 
    }
    catch (error) {
        alert("Failed to update product: " + (error.message || error));
    }
}


async function deleteProduct(productId) {
    if (!confirm("Are you sure you want to delete this product?")) {
        return;
    }
    try {
        await apiCall(`/api/products/${productId}/`, 'DELETE');
        // After successful delete, refresh the global products array from backend
        products = await apiCall('/api/products/'); 
        alert('Product deleted successfully!');
        renderProductList();
        loadProductsForSale(true, currentCategory, '');
        loadProductsForSale(false, currentCategory, productSearchInputCashier?.value || '');
        renderInventory();
        loadCategoriesForSales(true);
        loadCategoriesForCashier();
        fetchDashboardData(); 
    } catch (error) {
        alert("Failed to delete product: " + (error.message || error));
    }
}

// --- Sales (Admin & Cashier) ---
let currentCategory = "All";

const productListCashier = document.getElementById('product-list-cashier');
const cartListCashier = document.getElementById('cart-list-cashier');
const subtotalCashierSpan = document.getElementById('subtotal-cashier');
const taxCashierSpan = document.getElementById('tax-cashier');
const totalCashierSpan = document.getElementById('total-cashier');
const customerNameInputCashier = document.getElementById('customer-name');
const customerPhoneInputCashier = document.getElementById('customer-phone');
const productSearchInputCashier = document.getElementById('product-search');
const categoriesNavCashier = document.querySelector('.cashier-sidebar + .cashier-main-content .categories-nav');
const paymentMethodBtnsCashier = document.querySelectorAll('#cashier-app .payment-method-btn');
const clearCartBtnCashier = document.querySelector('#cashier-app .clear-cart-btn');
const holdOrderBtnCashier = document.querySelector('#cashier-app .hold-order-btn');
const printReceiptBtnCashier = document.getElementById('print-receipt-btn-cashier');

// Mpesa Modal elements
const mpesaPaymentModal = document.getElementById('mpesa-payment-modal');
const mpesaStatusMessage = document.getElementById('mpesa-status-message');
const mpesaCloseModalBtn = document.getElementById('mpesa-close-modal-btn');


const productListAdminSales = document.getElementById('product-list');
const cartListAdminSales = document.getElementById("cart-list");
const subtotalAdminSpan = document.getElementById('subtotal-admin');
const taxAdminSpan = document.getElementById('tax-admin');
const totalAdminSpan = document.getElementById("total-admin");
const customerNameInputAdminSales = document.getElementById("customer-name-admin");
const customerPhoneInputAdminSales = document.getElementById("customer-phone-admin");
const productSearchInputAdminSales = document.getElementById('product-search-admin');
const categoriesNavAdminSales = document.querySelector('#sales .categories-nav');
const paymentMethodBtnsAdminSales = document.querySelectorAll('#sales .payment-method-btn');
const clearCartBtnAdminSales = document.querySelector('#sales .clear-cart-btn');
const holdOrderBtnAdminSales = document.querySelector('#sales .hold-order-btn');


async function loadProductsForSale(isAdminView = false, categoryFilter = "All", searchTerm = "") {
    let targetElement = isAdminView ? productListAdminSales : productListCashier;

    if (!targetElement) {
        return;
    }

    targetElement.innerHTML = "";

    try {
        // Ensure products array is up-to-date before filtering/displaying
        products = await apiCall('/api/products/');

        const filteredProducts = products.filter(product => {
            const matchesCategory = (categoryFilter === "All" || product.category_name === categoryFilter);
            const matchesSearch = product.name.toLowerCase().includes(searchTerm.toLowerCase());
            return matchesCategory && matchesSearch;
        });

        if (filteredProducts.length === 0) {
            targetElement.innerHTML = `<p style="text-align: center; color: #7f8c8d; margin-top: 20px;">No products found.</p>`;
            return;
        }

        filteredProducts.forEach(product => {
            const productCard = document.createElement('div');
            productCard.classList.add('product-card');

            const existingCartItem = cart.find(item => item.id === product.id);

            const displayPrice = formatCurrency(product.price);

            if (existingCartItem) {
                productCard.classList.add('with-quantity');
                productCard.innerHTML = `
                    <img src="${product.image || 'https://placehold.co/120x120/E0E0E0/333333?text=Product'}" alt="${product.name}">
                    <div class="product-info">
                        <h4>${product.name}</h4>
                        <div class="product-details">
                            <span>${product.category_name || 'N/A'}</span>
                        </div>
                        <p class="price">${displayPrice}</p>
                        <div class="quantity-controls">
                            <button class="quantity-minus" data-id="${product.id}">-</button>
                            <span class="quantity">${existingCartItem.quantity}</span>
                            <button class="quantity-plus" data-id="${product.id}">+</button>
                        </div>
                    </div>
                `;
            } else {
                productCard.innerHTML = `
                    <img src="${product.image || 'https://placehold.co/120x120/E0E0E0/333333?text=Product'}" alt="${product.name}">
                    <h4>${product.name}</h4>
                    <div class="product-details">
                        <span>${product.category_name || 'N/A'}</span>
                    </div>
                    <p class="price">${displayPrice}</p>
                    <button class="add-to-dish-btn" data-id="${product.id}" ${product.stock <= 0 ? 'disabled' : ''}>Add To Dish</button>
                `;
            }
            targetElement.appendChild(productCard);
        });
    } catch (error) {
        console.error("SALES: Failed to load products for sale:", error);
        targetElement.innerHTML = `<p style="text-align: center; color: red; margin-top: 20px;">Failed to load products.</p>`;
    }
}

function addToCart(productId, quantityChange = 1) {
    const product = products.find(p => p.id === productId);
    if (!product) {
        return;
    }

    const existingCartItemIndex = cart.findIndex(item => item.id === productId);

    if (existingCartItemIndex > -1) {
        const currentCartQuantity = cart[existingCartItemIndex].quantity;
        const newQuantity = currentCartQuantity + quantityChange;

        if (newQuantity > 0) {
            if (quantityChange > 0 && product.stock < quantityChange) {
                alert(`Not enough stock for ${product.name}! Available: ${product.stock}. Cannot add ${quantityChange}.`);
                return;
            }
            
            cart[existingCartItemIndex].quantity = newQuantity;
            product.stock -= quantityChange;
        } else {
            product.stock += currentCartQuantity;
            cart.splice(existingCartItemIndex, 1);
        }
    } else if (quantityChange > 0) {
        if (product.stock === 0) {
            alert("Product is out of stock!");
            return;
        }
        cart.push({ ...product, quantity: 1 });
        product.stock--;
    }

    const currentPath = window.location.pathname;
    const isAdminView = currentPath === '/' || currentPath.includes('index.html');
    updateCartDisplay(isAdminView);
    const searchTermInput = isAdminView ? document.getElementById('product-search-admin') : document.getElementById('product-search');
    loadProductsForSale(isAdminView, currentCategory, searchTermInput?.value || '');
}

function removeFromCart(productId) {
    const itemToRemoveIndex = cart.findIndex(item => item.id === productId);
    if (itemToRemoveIndex === -1) {
        return;
    }

    const itemToRemove = cart[itemToRemoveIndex];
    const product = products.find(p => p.id === itemToRemove.id);

    if (product) {
        product.stock += itemToRemove.quantity;
    }

    cart.splice(itemToRemoveIndex, 1);

    const currentPath = window.location.pathname;
    const isAdminView = currentPath === '/' || currentPath.includes('index.html');
    updateCartDisplay(isAdminView);
    const searchTermInput = isAdminView ? document.getElementById('product-search-admin') : document.getElementById('product-search');
    loadProductsForSale(isAdminView, currentCategory, searchTermInput?.value || '');
}


function updateCartDisplay(isAdminView = false) {
    let currentCartList = isAdminView ? cartListAdminSales : cartListCashier;
    let currentSubtotalElement = isAdminView ? subtotalAdminSpan : subtotalCashierSpan;
    let currentTaxElement = isAdminView ? taxAdminSpan : taxCashierSpan;
    let currentTotalElement = isAdminView ? totalAdminSpan : totalCashierSpan;

    if (!currentCartList || !currentTotalElement) {
        return;
    }

    currentCartList.innerHTML = "";
    let subtotal = 0;

    if (cart.length === 0) {
        currentCartList.innerHTML = `<li style="text-align: center; color: #7f8c8d; padding: 20px;">No items in cart.</li>`;
    } else {
        cart.forEach((item) => {
            const li = document.createElement('li');
            li.classList.add('cart-item');
            li.innerHTML = `
                <img src="${item.image || 'https://placehold.co/60x60/E0E0E0/333333?text=Item'}" alt="${item.name}" class="cart-item-img">
                <div class="cart-item-details">
                    <span class="cart-item-name">${item.name}</span>
                    <span class="cart-item-price">${formatCurrency(item.price)}</span>
                </div>
                <div class="cart-item-quantity-controls">
                    <button class="quantity-minus" data-id="${item.id}">-</button>
                    <span class="quantity">${item.quantity}</span>
                    <button class="quantity-plus" data-id="${item.id}">+</button>
                </div>
                <button class="cart-item-remove" data-id="${item.id}"><i class="fas fa-times"></i></button>
            `;
            currentCartList.appendChild(li);
            subtotal += item.price * item.quantity;
        });
    }

    const tax = subtotal * TAX_RATE;
    const total = subtotal + tax;

    if (currentSubtotalElement) {
        currentSubtotalElement.textContent = `KSh ${subtotal.toFixed(2)}`;
        currentTaxElement.textContent = `KSh ${tax.toFixed(2)}`;
    }
    currentTotalElement.textContent = `KSh ${total.toFixed(2)}`;
}

async function performCheckout(customerNameInput, customerPhoneInput, totalElement) {
    const customerName = customerNameInput ? customerNameInput.value.trim() : 'N/A';
    const customerPhone = customerPhoneInput ? customerPhoneInput.value.trim() : 'N/A';

    if (!customerName || !customerPhone) {
        alert("Please enter customer name and phone number for the order.");
        return;
    }

    if (cart.length === 0) {
        alert("Cart is empty! Please add products before checking out.");
        return;
    }

    const selectedPaymentMethodBtn = document.querySelector('#cashier-app .payment-method-btn.active');
    const paymentMethod = selectedPaymentMethodBtn ? selectedPaymentMethodBtn.textContent.trim() : 'Cash';

    const orderData = {
        customer_name: customerName,
        customer_phone: customerPhone,
        items_for_write: cart.map(item => ({
            id: item.id,
            quantity: item.quantity
        })),
        payment_method: paymentMethod,
    };

    console.log("CHECKOUT: Attempting checkout with order data:", orderData);

    try {
        const newOrder = await apiCall('/api/orders/', 'POST', orderData);
        orders.push(newOrder); // Add the new order (initially pending for Mpesa)
        console.log("CHECKOUT: Order created:", newOrder);

        if (paymentMethod === 'Mpesa') {
            // If Mpesa, initiate STK push simulation
            await initiateMpesaPayment(newOrder.id, customerPhone, newOrder.total_amount);
        } else {
            // For Cash/Card, payment is considered complete immediately
            alert(`Sale completed successfully for ${newOrder.customer_name}! Total: ${formatCurrency(newOrder.total_amount)}`);
            handleSuccessfulOrderCompletion(newOrder);
        }

    } catch (error) {
        alert("Checkout failed: " + (error.message || error));
        console.error("CHECKOUT: Checkout error:", error);
    }
}

async function initiateMpesaPayment(orderId, phoneNumber, amount) {
    mpesaPaymentModal.style.display = 'flex';
    mpesaStatusMessage.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Initiating Mpesa STK Push... Please enter your Mpesa PIN.';
    console.log(`MPESA: Initiating Mpesa payment for Order ID: ${orderId}, Phone: ${phoneNumber}, Amount: ${amount}`);

    try {
        // Call the backend endpoint to simulate STK Push
        const response = await apiCall(`/api/orders/${orderId}/mpesa-stk-push/`, 'POST', {
            phone_number: phoneNumber,
            amount: amount
        });

        console.log("MPESA: STK Push response:", response);

        // Backend immediately returns 'Completed' for simulation
        if (response.payment_status === 'Completed') {
            mpesaStatusMessage.innerHTML = '<i class="fas fa-check-circle text-green-500"></i> Payment Completed Successfully!';
            // Fetch the updated order to get its latest status and transaction_id
            const updatedOrder = await apiCall(`/api/orders/${orderId}/`);
            handleSuccessfulOrderCompletion(updatedOrder);
            // Close modal after a short delay
            setTimeout(() => mpesaPaymentModal.style.display = 'none', 2000);
        } else {
            mpesaStatusMessage.innerHTML = `<i class="fas fa-times-circle text-red-500"></i> Mpesa Payment Failed: ${response.message || 'Unknown error'}`;
            // Keep modal open for user to see failure
        }
    } catch (error) {
        mpesaStatusMessage.innerHTML = `<i class="fas fa-times-circle text-red-500"></i> Mpesa Payment Error: ${error.message || 'Please try again.'}`;
        console.error("MPESA: STK Push error:", error);
    }
}

function handleSuccessfulOrderCompletion(order) {
    console.log("ORDER_COMPLETION: Handling successful order completion for order:", order.id);
    if (printReceiptBtnCashier) {
        printReceiptBtnCashier.style.display = 'inline-flex';
        printReceiptBtnCashier.onclick = () => printReceipt(order);
    }

    cart = [];
    if (customerNameInputCashier) customerNameInputCashier.value = "";
    if (customerPhoneInputCashier) customerPhoneInputCashier.value = "";

    const currentPath = window.location.pathname;
    const isAdminView = currentPath === '/' || currentPath.includes('index.html');

    updateCartDisplay(isAdminView);
    const searchTermInput = isAdminView ? document.getElementById('product-search-admin') : document.getElementById('product-search');
    loadProductsForSale(isAdminView, currentCategory, searchTermInput?.value || '');

    // Refresh data that might have changed due to stock deduction or new orders
    apiCall('/api/products/').then(data => products = data).catch(console.error);
    apiCall('/api/orders/').then(data => orders = data).catch(console.error);
    apiCall('/api/held-orders/').then(data => heldOrders = data).catch(console.error); // Refresh held orders

    if (document.getElementById('orders')?.style.display === 'block') {
        renderOrderHistory();
    }
    if (document.getElementById('reports')?.style.display === 'block') {
        renderReports();
    }
    if (document.getElementById('inventory')?.style.display === 'block') {
        renderInventory();
    }
    if (document.getElementById('accounting-section')?.style.display === 'block') {
        renderAccountingSummary();
    }
    if (document.getElementById('held-orders-section')?.style.display === 'block') { // Refresh held orders if visible
        renderHeldOrders();
    }
    fetchDashboardData(); 
}


function checkoutAdminSales() {
    const customerNameInput = document.getElementById("customer-name-admin");
    const customerPhoneInput = document.getElementById("customer-phone-admin");
    const totalElement = document.getElementById("total-admin");
    // Admin sales will default to Cash/Card, no Mpesa flow for simplicity here
    selectedPaymentMethod = document.querySelector('#sales .payment-method-btn.active')?.textContent.trim() || 'Cash';
    performCheckout(customerNameInput, customerPhoneInput, totalElement);
}

function checkoutCashier() {
    // selectedPaymentMethod is already updated by button clicks
    performCheckout(customerNameInputCashier, customerPhoneInputCashier, totalCashierSpan);
}


async function loadCategoriesForSales(isAdminView = false) {
    let categoriesNav = isAdminView ? categoriesNavAdminSales : categoriesNavCashier;
    if (!categoriesNav) {
        return;
    }

    try {
        categories = await apiCall('/api/categories/');
    } catch (error) {
        console.error("CATEGORIES: Failed to load categories:", error);
        return;
    }

    const uniqueCategories = ['All'];
    categories.forEach(cat => {
        if (!uniqueCategories.includes(cat.name)) {
            uniqueCategories.push(cat.name);
        }
    });

    categoriesNav.innerHTML = '';

    uniqueCategories.forEach(categoryName => {
        const categoryCount = categoryName === 'All'
            ? products.length
            : products.filter(p => p.category_name === categoryName).length;

        const button = document.createElement('button');
        button.classList.add('category-btn');
        if (categoryName === currentCategory) {
            button.classList.add('active');
        }
        button.dataset.category = categoryName;
        button.innerHTML = `${categoryName}<span>${categoryCount} Items</span>`;
        categoriesNav.appendChild(button);

        button.addEventListener('click', () => {
            document.querySelector('.category-btn.active')?.classList.remove('active');
            button.classList.add('active');
            currentCategory = categoryName;
            const searchTermInput = isAdminView ? document.getElementById('product-search-admin') : document.getElementById('product-search');
            loadProductsForSale(isAdminView, currentCategory, searchTermInput?.value || '');
        });
    });
}

const loadCategoriesForCashier = () => loadCategoriesForSales(false);


function clearCart(isAdminView = false) {
    if (confirm("Are you sure you want to clear the entire cart?")) {
        cart.forEach(itemInCart => {
            const product = products.find(p => p.id === itemInCart.id);
            if (product) {
                product.stock += itemInCart.quantity;
            }
        });

        cart = [];
        updateCartDisplay(isAdminView);
        const searchTermInput = isAdminView ? document.getElementById('product-search-admin') : document.getElementById('product-search');
        loadProductsForSale(isAdminView, currentCategory, searchTermInput?.value || '');

        if (!isAdminView && printReceiptBtnCashier) {
            printReceiptBtnCashier.style.display = 'none';
            printReceiptBtnCashier.onclick = null;
        }
    }
}

// Function to hold the current order
async function holdCurrentOrder() {
    if (cart.length === 0) {
        alert("Cart is empty! Nothing to hold.");
        return;
    }

    const customerName = customerNameInputCashier ? customerNameInputCashier.value.trim() : '';
    const customerPhone = customerPhoneInputCashier ? customerPhoneInputCashier.value.trim() : '';

    if (!customerName && !customerPhone) {
        if (!confirm("No customer name or phone entered. Do you want to hold this order anonymously?")) {
            return;
        }
    }

    const totalAmountText = totalCashierSpan.textContent;
    const totalAmount = parseFloat(totalAmountText.replace('KSh ', ''));

    if (isNaN(totalAmount) || totalAmount <= 0) {
        alert("Invalid total amount. Cannot hold order.");
        return;
    }

    const itemsForBackend = cart.map(item => ({
        product_id: item.id, // Use product_id for backend (if needed, though HeldOrder uses generic items)
        product_name: item.name,
        quantity: item.quantity,
        price: item.price // Use 'price' for HeldOrder items
    }));

    const heldOrderData = {
        customer_name: customerName,
        customer_phone: customerPhone,
        items: itemsForBackend,
        total_amount: totalAmount,
        status: 'Held'
    };

    console.log("HELD_ORDER: Attempting to hold order:", heldOrderData);

    try {
        await apiCall('/api/held-orders/', 'POST', heldOrderData);
        alert("Order held successfully!");
        
        // Clear current cart and customer info
        cart = [];
        if (customerNameInputCashier) customerNameInputCashier.value = "";
        if (customerPhoneInputCashier) customerPhoneInputCashier.value = "";
        updateCartDisplay(false);
        loadProductsForSale(false, currentCategory, productSearchInputCashier?.value || '');

        // Refresh held orders list
        fetchAndRenderHeldOrders();
        console.log("HELD_ORDER: Order held and UI updated.");
    } catch (error) {
        alert("Failed to hold order: " + (error.message || error));
        console.error("HELD_ORDER: Error holding order:", error);
    }
}


// --- Inventory Management (Admin) ---
async function renderInventory() {
    const thresholdInput = document.getElementById("stock-threshold");
    // Corrected selector: Directly target the tbody by its ID
    const tbody = document.getElementById("inventory-table"); 

    if (!tbody) {
        console.error("RENDER_INVENTORY: Target tbody #inventory-table not found.");
        return;
    }
    if (!thresholdInput) {
        console.error("RENDER_INVENTORY: Threshold input #stock-threshold not found.");
        return;
    }

    tbody.innerHTML = "";

    const threshold = parseInt(thresholdInput.value);

    if (isNaN(threshold) || threshold < 0) {
        alert("Please enter a valid non-negative number for the stock threshold.");
        thresholdInput.value = 5;
        // Re-call renderInventory to apply default and re-render
        renderInventory(); 
        return;
    }

    try {
        // Explicitly re-fetch products before rendering inventory
        products = await apiCall('/api/products/');
        console.log("RENDER_INVENTORY: Fetched products for rendering inventory:", products);
        console.log("RENDER_INVENTORY: Number of products to filter:", products.length);

        const filteredProducts = products.filter(product => product.stock <= threshold);
        console.log("RENDER_INVENTORY: Filtered products (stock <= " + threshold + "):", filteredProducts);


        if (filteredProducts.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4">No products found below the specified stock threshold.</td></tr>';
            return;
        }

        filteredProducts.forEach(product => {
            const tr = document.createElement("tr");
            const status = product.stock === 0 ? 'Out of Stock' : 'Low Stock';
            const statusClass = product.stock === 0 ? 'out-of-stock-status' : 'low-stock-status';

            tr.innerHTML = `
                <td>${product.name}</td>
                <td>${formatCurrency(product.price)}</td>
                <td>${product.stock}</td>
                <td class="${statusClass}"><strong>${status}</strong></td>
            `;
            tbody.appendChild(tr);
        });
        console.log("RENDER_INVENTORY: Inventory rendered successfully.");
    } catch (error) {
        console.error("INVENTORY: Failed to render inventory:", error);
        tbody.innerHTML = '<tr><td colspan="4" style="color: red; text-align: center;">Failed to load inventory data.</td></tr>';
    }
}

// --- Supplier Management (Admin) ---
async function addSupplier(e) {
    e.preventDefault();

    const nameInput = document.getElementById("supplier-name");
    const phoneInput = document.getElementById("supplier-phone");
    const companyInput = document.getElementById("supplier-company");

    const name = nameInput.value.trim();
    const phone = phoneInput.value.trim();
    const company = companyInput.value.trim();

    if (!name || !phone || !company) {
        alert("Please fill in all supplier fields (Name, Phone, Company).");
        return;
    }

    try {
        const newSupplier = await apiCall('/api/suppliers/', 'POST', { name, phone, company });
        // After successful add, refresh the global suppliers array from backend
        suppliers = await apiCall('/api/suppliers/');
        alert('Supplier added successfully!');
        renderSupplierList();
        fetchDashboardData(); 
        nameInput.value = "";
        phoneInput.value = "";
        companyInput.value = "";
    } catch (error) {
        alert("SUPPLIER_MGMT: Failed to add supplier: " + (error.message || error));
    }
}

async function renderSupplierList() {
    const list = document.getElementById("supplier-list");
    if (!list) return;

    list.innerHTML = "";

    try {
        // Explicitly re-fetch suppliers before rendering
        suppliers = await apiCall('/api/suppliers/');
        if (suppliers.length === 0) {
            list.innerHTML = "<li>No suppliers added yet.</li>";
            return;
        }

        suppliers.forEach((s) => {
            const li = document.createElement("li");
            li.innerHTML = `
                <span>${s.name} - ${s.company} - ${s.phone}</span>
                <button onclick="deleteSupplier(${s.id})" class="delete-btn">Delete</button>
            `;
            list.appendChild(li);
        });
    } catch (error) {
        console.error("SUPPLIER_MGMT: Failed to render supplier list:", error);
        list.innerHTML = '<li style="color: red; text-align: center;">Failed to load suppliers.</li>';
    }
}

async function deleteSupplier(supplierId) {
    if (!confirm("Are you sure you want to delete this supplier?")) {
        return;
    }
    try {
        await apiCall(`/api/suppliers/${supplierId}/`, 'DELETE');
        // After successful delete, refresh the global suppliers array from backend
        suppliers = await apiCall('/api/suppliers/');
        alert('Supplier deleted successfully!');
        renderSupplierList();
        fetchDashboardData(); 
    }
    catch (error) {
        alert("SUPPLIER_MGMT: Failed to delete supplier: " + (error.message || error));
    }
}

// --- Category Management (Admin) ---
async function addCategory(e) {
    e.preventDefault();

    const nameInput = document.getElementById("category-name");
    const name = nameInput.value.trim();
    if (!name) {
        alert("Category name is required.");
        return;
    }

    try {
        const newCategory = await apiCall('/api/categories/', 'POST', { name: name });
        // After successful add, refresh the global categories array from backend
        categories = await apiCall('/api/categories/');
        alert('Category added successfully!');
        renderCategoryList();
        loadCategoriesForCashier();
        loadCategoriesForSales(true);
        fetchDashboardData(); 
        nameInput.value = "";
    } catch (error) {
        alert("CATEGORY_MGMT: Failed to add category: " + (error.message || error));
    }
}

async function renderCategoryList() {
    const list = document.getElementById("category-list");
    if (!list) return;

    list.innerHTML = "";

    try {
        // Explicitly re-fetch categories before rendering
        categories = await apiCall('/api/categories/');
        if (categories.length === 0) {
            list.innerHTML = "<li>No categories added yet.</li>";
            return;
        }

        categories.forEach((cat) => {
            const li = document.createElement("li");
            li.innerHTML = `
                <span>${cat.name.charAt(0).toUpperCase() + cat.name.slice(1)}</span>
                <button onclick="deleteCategory(${cat.id})" class="delete-btn">Delete</button>
            `;
            list.appendChild(li);
        });
    } catch (error) {
        console.error("CATEGORY_MGMT: Failed to render category list:", error);
        list.innerHTML = '<li style="color: red; text-align: center;">Failed to load categories.</li>';
    }
}

async function deleteCategory(categoryId) {
    if (!confirm("Are you sure you want to delete this category?")) {
        return;
    }
    const categoryToDelete = categories.find(cat => cat.id === categoryId);
    if (!categoryToDelete) return;

    const productsInCategory = products.filter(p => p.category === categoryId);
    if (productsInCategory.length > 0) {
        if (!confirm(`There are ${productsInCategory.length} products associated with this category. Deleting it will keep products, but their category will be nullified. Continue?`)) {
            return;
        }
    }

    try {
        await apiCall(`/api/categories/${categoryId}/`, 'DELETE');
        // After successful delete, refresh the global categories array from backend
        categories = await apiCall('/api/categories/');
        alert('Category deleted successfully!');
        renderCategoryList();
        loadCategoriesForCashier();
        loadCategoriesForSales(true);
        products = await apiCall('/api/products/'); // Products might have changed category_name to null
        fetchDashboardData(); 
    } catch (error) {
        alert("CATEGORY_MGMT: Failed to delete category: " + (error.message || error));
    }
}


// --- Order History Management (Admin) ---
async function renderOrderHistory() {
    const list = document.getElementById("order-list");
    if (!list) return;

    list.innerHTML = "";

    try {
        // Explicitly re-fetch orders before rendering
        orders = await apiCall('/api/orders/');
        if (orders.length === 0) {
            list.innerHTML = "<li>No orders yet.</li>";
            return;
        }

        const sortedOrders = [...orders].sort((a, b) => new Date(b.order_date) - new Date(a.order_date));

        sortedOrders.forEach(order => {
            const li = document.createElement("li");
            li.classList.add("order-item");

            // Ensure order.items is an array before mapping
            const itemsList = Array.isArray(order.items) ? order.items.map(item => `
                <li>${item.quantity}x ${item.product_name} (${formatCurrency(item.price_at_time_of_sale)})</li>
            `).join("") : '';


            li.innerHTML = `
                <h3>Order ID: #${order.id}</h3>
                <p><strong>Date:</strong> ${new Date(order.order_date).toLocaleString()}</p>
                <p><strong>Customer:</strong> ${order.customer_name || 'N/A'} (${order.customer_phone || 'N/A'})</p>
                <p><strong>Total:</strong> ${formatCurrency(order.total_amount)}</p>
                <p><strong>Payment Method:</strong> ${order.payment_method || 'N/A'}</p>
                <p><strong>Payment Status:</strong> <span class="status-${(order.payment_status || 'unknown').toLowerCase()}">${order.payment_status || 'N/A'}</span></p>
                ${order.transaction_id ? `<p><strong>Transaction ID:</strong> ${order.transaction_id}</p>` : ''}
                <h4>Items:</h4>
                <ul>${itemsList}</ul>
                <div class="order-actions">
                    <button onclick="deleteOrder(${order.id})" class="btn btn-danger btn-sm">Delete Order</button>
                    <button class="btn btn-primary btn-sm print-receipt-btn" data-order-id="${order.id}">
                        <i class="fas fa-print"></i> Print Receipt
                    </button>
                </div>
                <hr>
            `;
            list.appendChild(li);
        });

        document.querySelectorAll('.print-receipt-btn').forEach(button => {
            button.addEventListener('click', (event) => {
                const orderId = parseInt(event.currentTarget.dataset.orderId);
                const orderToPrint = orders.find(order => order.id === orderId);
                if (orderToPrint) {
                    printReceipt(orderToPrint);
                } else {
                    console.error("ORDER_HISTORY: Order not found for printing:", orderId);
                    alert("Could not find order details for printing.");
                }
            });
        });

    } catch (error) {
        console.error("ORDER_HISTORY: Failed to render order history:", error);
        list.innerHTML = '<li style="color: red; text-align: center;">Failed to load order history.</li>';
    }
}

async function deleteOrder(orderId) {
    if (!confirm("Are you sure you want to delete this order? This action cannot be undone.")) {
        return;
    }
    try {
        await apiCall(`/api/orders/${orderId}/`, 'DELETE');
        // After successful delete, refresh the global orders array from backend
        orders = await apiCall('/api/orders/');
        alert('Order deleted successfully!');
        renderOrderHistory();
        renderReports();
        fetchDashboardData(); 
    } catch (error) {
        alert("ORDER_HISTORY: Failed to delete order: " + (error.message || error));
    }
}

// --- Reports Management (Admin) ---
async function renderReports() {
    const reportTotalOrders = document.getElementById("total-orders");
    const reportTotalRevenue = document.getElementById("total-revenue");
    const reportTotalItems = document.getElementById("total-items-sold");
    const salesReportTableBody = document.getElementById("sales-report-body");

    if (!reportTotalOrders || !reportTotalRevenue || !reportTotalItems || !salesReportTableBody) return;

    try {
        // The /api/orders/reports/ endpoint does not return a paginated response,
        // so we don't need to extract 'results'. apiCall handles this.
        const reportData = await apiCall('/api/orders/reports/');

        // Ensure default values if reportData properties are missing
        reportData.total_orders = reportData.total_orders || 0;
        reportData.total_revenue = reportData.total_revenue || 0;
        reportData.total_items_sold = reportData.total_items_sold || 0;
        reportData.detailed_sales = reportData.detailed_sales || [];

        reportTotalOrders.textContent = reportData.total_orders;
        reportTotalRevenue.textContent = formatCurrency(reportData.total_revenue);
        reportTotalItems.textContent = reportData.total_items_sold;

        salesReportTableBody.innerHTML = "";
        if (reportData.detailed_sales.length === 0) {
            const row = salesReportTableBody.insertRow();
            const cell = row.insertCell();
            cell.colSpan = 7; // Increased colspan for new columns
            cell.textContent = "No sales data available.";
            cell.style.textAlign = "center";
            return;
        }

        reportData.detailed_sales.forEach(order => {
            const row = salesReportTableBody.insertRow();
            const itemsSummary = order.items.map(item => `${item.quantity}x ${item.product_name}`).join(', ');
            row.innerHTML = `
                <td>${order.id}</td>
                <td>${new Date(order.order_date).toLocaleString()}</td>
                <td>${itemsSummary}</td>
                <td>${formatCurrency(order.total_amount)}</td>
                <td>${order.payment_method || 'N/A'}</td>
                <td><span class="status-${(order.payment_status || 'unknown').toLowerCase()}">${order.payment_status || 'N/A'}</span></td>
                <td>${order.customer_name || 'N/A'}</td>
            `;
        });

    } catch (error) {
        console.error("REPORTS: Failed to render reports:", error);
        reportTotalOrders.textContent = "Error";
        reportTotalRevenue.textContent = "Error";
        reportTotalItems.textContent = "Error";
        salesReportTableBody.innerHTML = '<tr><td colspan="7" style="color: red; text-align: center;">Failed to load report data.</td></tr>';
    }
}

// --- Accounting Summary (Cashier) ---
// The global POLLING_INTERVAL is already defined at the top of the file.

async function renderAccountingSummary() {
    const todaySalesEl = document.getElementById('today-sales');
    const cashSalesEl = document.getElementById('cash-sales');
    const cardSalesEl = document.getElementById('card-sales');
    const mpesaSalesEl = document.getElementById('mpesa-sales');
    const todayOrdersEl = document.getElementById('today-orders');
    const totalTaxCollectedEl = document.getElementById('total-tax-collected');
    const accountingTransactionsBody = document.getElementById('accounting-transactions-body');
    const reportStartDateInput = document.getElementById('report-start-date');
    const reportEndDateInput = document.getElementById('report-end-date');

    const today = new Date();
    const YYYY = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayFormatted = `${YYYY}-${mm}-${dd}`;

    if (!reportStartDateInput.value) reportStartDateInput.value = todayFormatted;
    if (!reportEndDateInput.value) reportEndDateInput.value = todayFormatted;

    const startDate = reportStartDateInput.value;
    const endDate = reportEndDateInput.value;

    let url = '/api/orders/reports/';
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    if (params.toString()) url += `?${params.toString()}`;

    console.log("ACCOUNTING: Attempting to fetch accounting reports from:", url); // Debug log

    try {
        // The /api/orders/reports/ endpoint does not return a paginated response,
        // so we don't need to extract 'results'. apiCall handles this.
        const reportData = await apiCall(url);

        // Ensure default values if reportData properties are missing
        reportData.total_orders = reportData.total_orders || 0;
        reportData.total_revenue = reportData.total_revenue || 0;
        reportData.sales_by_payment_method = reportData.sales_by_payment_method || {};
        reportData.sales_by_payment_method.Cash = reportData.sales_by_payment_method.Cash || 0;
        reportData.sales_by_payment_method.Card = reportData.sales_by_payment_method.Card || 0;
        reportData.sales_by_payment_method.Mpesa = reportData.sales_by_payment_method.Mpesa || 0;
        reportData.total_orders = reportData.total_orders || 0;
        reportData.total_tax_collected = reportData.total_tax_collected || 0;
        reportData.detailed_sales = reportData.detailed_sales || [];


        todaySalesEl.textContent = formatCurrency(reportData.total_revenue);
        cashSalesEl.textContent = formatCurrency(reportData.sales_by_payment_method.Cash);
        cardSalesEl.textContent = formatCurrency(reportData.sales_by_payment_method.Card);
        mpesaSalesEl.textContent = formatCurrency(reportData.sales_by_payment_method.Mpesa);

        todayOrdersEl.textContent = reportData.total_orders;
        totalTaxCollectedEl.textContent = formatCurrency(reportData.total_tax_collected);

        accountingTransactionsBody.innerHTML = "";
        if (reportData.detailed_sales.length === 0) {
            const row = accountingTransactionsBody.insertRow();
            const cell = row.insertCell();
            cell.colSpan = 7; // Increased colspan for new columns
            cell.textContent = "No transactions for selected period.";
            cell.style.textAlign = "center";
            return;
        }

        reportData.detailed_sales.forEach(order => {
            const row = accountingTransactionsBody.insertRow();
            const itemsSummary = order.items.map(item => `${item.quantity}x ${item.product_name}`).join(', ');
            row.innerHTML = `
                <td>${order.id}</td>
                <td>${new Date(order.order_date).toLocaleString()}</td>
                <td>${order.customer_name || 'N/A'}</td>
                 <td>${formatCurrency(order.total_amount)}</td>
                <td>${itemsSummary}</td>
                <td><span class="status-${(order.payment_status || 'unknown').toLowerCase()}">${order.payment_status || 'N/A'}</span></td>
                <td>${order.payment_method || 'N/A'}</td>
            `;
        });

    } catch (error) {
        console.error("ACCOUNTING: Failed to render accounting summary:", error);
        // Add more detailed error logging
        if (error instanceof Error && error.message.includes("HTTP error! Status:")) {
            console.error("ACCOUNTING: Full error object (if available):", error);
            // If the error message indicates an HTTP error, it means apiCall already tried to parse JSON
            // and failed, or the response was not JSON.
            // If the original response was HTML, the error.message might contain the HTML.
            console.error("ACCOUNTING: Possible non-JSON response or detailed API error:", error.message);
        } else {
            console.error("ACCOUNTING: Non-HTTP error or unexpected error structure:", error);
        }
        todaySalesEl.textContent = "Error";
        cashSalesEl.textContent = "Error";
        cardSalesEl.textContent = "Error";
        mpesaSalesEl.textContent = "Error";
        todayOrdersEl.textContent = "Error";
        totalTaxCollectedEl.textContent = "Error";
        accountingTransactionsBody.innerHTML = '<tr><td colspan="7" style="color: red; text-align: center;">Failed to load accounting data.</td></tr>';
    }
}

function exportAccountingReport() {
    const reportStartDateInput = document.getElementById('report-start-date');
    const reportEndDateInput = document.getElementById('report-end-date');
    const startDate = reportStartDateInput.value;
    const endDate = reportEndDateInput.value;

    let url = '/api/orders/reports/';
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    if (params.toString()) url += `?${params.toString()}`;

    console.log("ACCOUNTING_EXPORT: Attempting to export accounting reports from:", url);

    apiCall(url)
        .then(reportData => {
            let csvContent = "Order ID,Date,Customer,Items,Amount,Payment Method,Payment Status,Transaction ID\n";
            reportData.detailed_sales.forEach(order => {
                const itemsSummary = order.items.map(item => `${item.quantity}x ${item.product_name}`).join('; ');
                const row = [
                    order.id,
                    new Date(order.order_date).toLocaleString(),
                    `"${order.customer_name || 'N/A'}"`,
                    `"${itemsSummary}"`,
                    order.total_amount,
                    order.payment_method || 'N/A',
                    order.payment_status || 'N/A',
                    order.transaction_id || 'N/A'
                ].join(',');
                csvContent += row + "\n";
            });

            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            if (link.download !== undefined) {
                const url = URL.createObjectURL(blob);
                link.setAttribute('href', url);
                link.setAttribute('download', `accounting_report_${startDate}_to_${endDate}.csv`);
                link.style.visibility = 'hidden';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            } else {
                alert("Your browser does not support downloading files directly. Please copy the data manually.");
            }
        })
        .catch(error => {
            console.error("ACCOUNTING_EXPORT: Error exporting report:", error);
            alert("Failed to export report. Please try again.");
        });
}


// --- Print Receipt Functions ---

function generateReceiptContent(orderData) {
    const companyName = "Mwipi Restuarant";
    const companyAddress = "154 Thika Rd, Nairobi, Kenya";
    const companyPhone = "+254 741 189 878";

    const orderDate = new Date(orderData.order_date).toLocaleString();
    const subtotal = orderData.total_amount / (1 + TAX_RATE);
    const taxAmount = orderData.total_amount - subtotal;

    let itemsHtml = '';
    orderData.items.forEach(item => {
        itemsHtml += `
            <div class="receipt-item">
                <span class="item-name">${item.quantity}x ${item.product_name}</span>
                <span class="item-price">${formatCurrency(item.price_at_time_of_sale * item.quantity)}</span>
            </div>
        `;
    });

    return `
        <div class="receipt-container">
            <div class="receipt-header">
                <h2>${companyName}</h2>
                <p>${companyAddress}</p>
                <p>${companyPhone}</p>
                <p>--- Sales Receipt ---</p>
            </div>
            <div class="receipt-details">
                <p><strong>Order ID:</strong> #${orderData.id}</p>
                <p><strong>Date:</strong> ${orderDate}</p>
                <p><strong>Customer:</strong> ${orderData.customer_name || 'Walk-in'}</p>
                <p><strong>Phone:</strong> ${orderData.customer_phone || 'N/A'}</p>
                <p><strong>Payment Status:</strong> ${orderData.payment_status || 'N/A'}</p>
                ${orderData.transaction_id ? `<p><strong>Transaction ID:</strong> ${orderData.transaction_id}</p>` : ''}
            </div>
            <div class="receipt-items-list">
                <h3>Items</h3>
                ${itemsHtml}
            </div>
            <div class="receipt-summary">
                <div class="summary-line">
                    <span>Subtotal:</span>
                    <span>${formatCurrency(subtotal)}</span>
                </div>
                <div class="summary-line">
                    <span>Tax (${(TAX_RATE * 100).toFixed(0)}%):</span>
                    <span>${formatCurrency(taxAmount)}</span>
                </div>
                <div class="summary-line total-line">
                    <span>Total:</span>
                    <span>${formatCurrency(orderData.total_amount)}</span>
                </div>
                <div class="summary-line">
                    <span>Payment Method:</span>
                    <span>${orderData.payment_method || 'Cash'}</span>
                </div>
            </div>
            <div class="receipt-footer">
                <p>Thank you for your purchase!</p>
                <p>Visit us again soon!</p>
            </div>
        </div>
    `;
}

function printReceipt(orderData) {
    const receiptContent = generateReceiptContent(orderData);
    const printWindow = window.open('', '_blank', 'width=400,height=600');
    if (!printWindow) {
        alert("Please allow pop-ups for printing receipts.");
        return;
    }

    const cssLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
                        .map(link => `<link rel="stylesheet" href="${link.href}">`)
                        .join('');

    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Receipt - Order #${orderData.id}</title>
            ${cssLinks}
            <style>
                body {
                    font-family: 'Inter', sans-serif;
                    margin: 0;
                    padding: 0;
                    background-color: white;
                    color: black;
                }
                .receipt-container {
                    width: 100%;
                    max-width: 300px;
                    margin: 0 auto;
                    padding: 10px;
                    box-sizing: border-box;
                    font-size: 12px;
                }
                .receipt-header, .receipt-details, .receipt-items-list, .receipt-summary, .receipt-footer {
                    margin-bottom: 10px;
                    padding-bottom: 5px;
                    border-bottom: 1px dashed #ccc;
                }
                .receipt-header h2 {
                    text-align: center;
                    margin: 5px 0;
                    font-size: 1.5em;
                }
                .receipt-header p, .receipt-footer p {
                    text-align: center;
                    margin: 2px 0;
                }
                .receipt-details p {
                    margin: 2px 0;
                }
                .receipt-items-list h3 {
                    margin-top: 0;
                    margin-bottom: 5px;
                    font-size: 1.1em;
                }
                .receipt-item {
                    display: flex;
                    justify-content: space-between;
                    margin-bottom: 3px;
                }
                .receipt-item .item-name {
                    flex-grow: 1;
                    padding-right: 10px;
                }
                .receipt-item .item-price {
                    white-space: nowrap;
                }
                .receipt-summary .summary-line {
                    display: flex;
                    justify-content: space-between;
                    margin-bottom: 3px;
                }
                .receipt-summary .total-line {
                    font-weight: bold;
                    font-size: 1.2em;
                    border-top: 1px dashed #ccc;
                    padding-top: 5px;
                    margin-top: 5px;
                }

                @media print {
                    body * {
                        visibility: hidden;
                    }
                    .receipt-container, .receipt-container * {
                        visibility: visible;
                    }
                    .receipt-container {
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 100%;
                    }
                }
            </style>
        </head>
        <body>
            ${receiptContent}
        </body>
        </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
}


// --- UI Customization Settings (Django DB) ---

// Apply UI settings to the DOM
function applyUISettings(settings) {
    document.body.classList.remove('light-theme', 'dark-theme');
    document.body.classList.add(settings.theme + '-theme');

    document.body.classList.remove('font-small', 'font-medium', 'font-large');
    document.body.classList.add(settings.fontSize + '-font');

    document.documentElement.style.setProperty('--accent-color', settings.accentColor);

    const themeRadio = document.getElementById('theme-' + settings.theme);
    if (themeRadio) themeRadio.checked = true;

    const fontSizeRadio = document.getElementById('font-' + settings.fontSize);
    if (fontSizeRadio) fontSizeRadio.checked = true;

    const accentColorPicker = document.getElementById('accent-color-picker');
    if (accentColorPicker) accentColorPicker.value = settings.accentColor;
}

// Load UI settings from Django backend
async function loadUISettings() {
    console.log("SETTINGS: Attempting to load UI settings.");
    try {
        // Fetch settings for the current user
        const settings = await apiCall('/api/ui-settings/me/');
        // Merge fetched settings with defaults, giving precedence to fetched settings
        applyUISettings({ ...DEFAULT_UI_SETTINGS, ...settings });
        console.log("SETTINGS: UI Settings loaded and applied:", settings);
    } catch (error) {
        console.error("SETTINGS: Error loading UI settings from Django backend:", error);
        applyUISettings(DEFAULT_UI_SETTINGS); // Fallback to defaults on error or if not found
        console.log("SETTINGS: Applied default UI settings due to error.");
    }
}

// Save UI settings to Django backend
async function saveUISettings() {
    // These lines are correct and safely get values or fall back to defaults.
    const theme = document.querySelector('input[name="theme"]:checked')?.value || DEFAULT_UI_SETTINGS.theme;
    const fontSize = document.querySelector('input[name="font-size"]:checked')?.value || DEFAULT_UI_SETTINGS.fontSize;
    const accentColor = document.getElementById('accent-color-picker')?.value || DEFAULT_UI_SETTINGS.accentColor;

    const settingsToSave = { theme, fontSize, accentColor };
    console.log("SETTINGS: Attempting to save UI settings:", settingsToSave);

    try {
        // Use PUT to update or create the settings for the current user
        await apiCall('/api/ui-settings/me/', 'PUT', settingsToSave);
        alert("UI Settings saved successfully!");
        applyUISettings(settingsToSave); // Apply immediately after successful save
        console.log("SETTINGS: UI Settings saved successfully.");
    }
    catch (error) {
        console.error("SETTINGS: Error saving UI settings to Django backend:", error);
        alert("Failed to save UI settings. Please try again.");
    }
}

// Reset UI settings to default and delete from Django backend
async function resetUISettings() {
    if (!confirm("Are you sure you want to reset UI settings to default? This will remove your saved preferences.")) {
        return;
    }
    console.log("SETTINGS: Attempting to reset UI settings.");

    try {
        // Delete the settings for the current user
        await apiCall('/api/ui-settings/me/', 'DELETE');
        applyUISettings(DEFAULT_UI_SETTINGS);
        alert("UI Settings reset to default!");
        console.log("SETTINGS: UI Settings reset to default successfully.");
    } catch (error) {
        console.error("SETTINGS: Error resetting UI settings in Django backend:", error);
        alert("Failed to reset UI settings. Please try again.");
        applyUISettings(DEFAULT_UI_SETTINGS); // Ensure defaults are applied even if delete fails
    }
}


// --- Table Services Management (Django DB) ---
const tableLayoutGrid = document.getElementById('table-layout-grid');
const addTableBtn = document.getElementById('add-table-btn');
const refreshTablesBtn = document.getElementById('refresh-tables-btn');
const tableFormModal = document.getElementById('table-form-modal');
const newTableForm = document.getElementById('new-table-form');
const closeTableModalBtn = document.querySelector('#table-form-modal .close-modal-btn');

let tables = []; // Local array to hold table data

async function fetchAndRenderTables() {
    console.log("TABLES: Fetching and rendering tables.");
    try {
        // apiCall now handles pagination and returns the 'results' array directly
        tables = await apiCall('/api/tables/');
        displayTables();
        console.log("TABLES: Tables fetched:", tables);
    } catch (error) {
        console.error("TABLES: Error fetching tables from Django backend:", error);
        tableLayoutGrid.innerHTML = '<p style="text-align: center; color: red;">Failed to load tables.</p>';
    }
}

function renderTables() {
    console.log("TABLES: renderTables called.");
    tableLayoutGrid.innerHTML = '<p style="text-align: center; color: #7f8c8d;">Loading tables...</p>';
    fetchAndRenderTables();

    if (window.tablePollingInterval) {
        clearInterval(window.tablePollingInterval);
    }
    window.tablePollingInterval = setInterval(fetchAndRenderTables, POLLING_INTERVAL);
}

function displayTables() {
    console.log("TABLES: Displaying tables.");
    tableLayoutGrid.innerHTML = '';
    if (tables.length === 0) {
        tableLayoutGrid.innerHTML = '<p style="text-align: center; color: #7f8c8d;">No tables added yet.</p>';
        return;
    }

    tables.forEach(table => {
        const tableCard = document.createElement('div');
        tableCard.classList.add('table-card', table.status.toLowerCase().replace(/ /g, '-'));
        tableCard.innerHTML = `
            <h3>${table.name}</h3>
            <p><strong>Status:</strong> ${table.status}</p>
            <p>Capacity: ${table.capacity}</p>
            ${table.status === 'Occupied' ? `<p>Guests: ${table.guests || 'N/A'}</p><p>Order: #${table.order_id || 'N/A'}</p>` : ''}
            <div class="table-actions">
                ${table.status === 'Available' ? `<button class="action-btn small-btn primary-btn" data-id="${table.id}" data-action="seat">Seat Customer</button>` : ''}
                ${table.status === 'Occupied' ? `<button class="action-btn small-btn" data-id="${table.id}" data-action="view-order">View Order</button>` : ''}
                ${table.status === 'Occupied' ? `<button class="action-btn small-btn reset-btn" data-id="${table.id}" data-action="clear-table">Clear Table</button>` : ''}
                ${table.status === 'Needs Cleaning' ? `<button class="action-btn small-btn primary-btn" data-id="${table.id}" data-action="mark-clean">Mark Clean</button>` : ''}
                <button class="action-btn small-btn delete-btn" data-id="${table.id}" data-action="delete-table">Delete</button>
            </div>
        `;
        tableLayoutGrid.appendChild(tableCard);
    });

    tableLayoutGrid.querySelectorAll('.table-actions button').forEach(button => {
        button.addEventListener('click', async (event) => {
            const tableId = event.target.dataset.id;
            const action = event.target.dataset.action;
            const table = tables.find(t => t.id === parseInt(tableId));

            if (!table) return;

            console.log(`TABLES: Table action: ${action} for table ${tableId}`);

            try {
                switch (action) {
                    case 'seat':
                        const guests = prompt(`How many guests for ${table.name}?`);
                        if (guests !== null && !isNaN(parseInt(guests)) && parseInt(guests) > 0) {
                            await updateTableStatus(table.id, 'Occupied', { guests: parseInt(guests), order_id: 'TBD' + Date.now() });
                        } else {
                            alert("Invalid number of guests.");
                        }
                        break;
                    case 'view-order':
                        alert(`Viewing order for ${table.name}. Order ID: ${table.order_id || 'N/A'}`);
                        break;
                    case 'clear-table':
                        if (confirm(`Are you sure you want to clear ${table.name}? This will mark it as 'Needs Cleaning'.`)) {
                            await updateTableStatus(table.id, 'Needs Cleaning');
                        }
                        break;
                    case 'mark-clean':
                        if (confirm(`Mark ${table.name} as clean and available?`)) {
                            await updateTableStatus(table.id, 'Available', { guests: null, order_id: null });
                        }
                        break;
                    case 'delete-table':
                        if (confirm(`Are you sure you want to delete ${table.name}?`)) {
                            await deleteTable(table.id);
                        }
                        break;
                }
            } catch (error) {
                alert(`Operation failed: ${error.message}`);
                console.error(`TABLES: Error performing action ${action} on table ${tableId}:`, error);
            }
        });
    });
}

async function addTable(e) {
    e.preventDefault();

    const tableName = document.getElementById('table-name').value.trim();
    const tableCapacity = parseInt(document.getElementById('table-capacity').value);

    if (!tableName || isNaN(tableCapacity) || tableCapacity <= 0) {
        alert("Please enter a valid table name and a positive capacity.");
        return;
    }
    console.log("TABLES: Attempting to add table:", { tableName, tableCapacity });

    try {
        await apiCall('/api/tables/', 'POST', {
            name: tableName,
            capacity: tableCapacity,
            status: 'Available',
            guests: null,
            order_id: null
        });
        alert("Table added successfully!");
        newTableForm.reset();
        tableFormModal.style.display = 'none';
        fetchAndRenderTables();
        console.log("TABLES: Table added successfully.");
    } catch (error) {
        alert("Failed to add table: " + error.message);
        console.error("TABLES: Error adding table:", error);
    }
}

async function updateTableStatus(tableId, newStatus, additionalData = {}) {
    console.log(`TABLES: Updating table ${tableId} status to ${newStatus} with data:`, additionalData);
    try {
        await apiCall(`/api/tables/${tableId}/`, 'PATCH', {
            status: newStatus,
            ...additionalData
        });
        alert(`Table status updated to ${newStatus}!`);
        fetchAndRenderTables();
        console.log("TABLES: Table status updated successfully.");
    } catch (error) {
        alert("Failed to update table status: " + error.message);
        console.error("TABLES: Error updating table status:", error);
    }
}

async function deleteTable(tableId) {
    console.log("TABLES: Attempting to delete table:", tableId);
    try {
        await apiCall(`/api/tables/${tableId}/`, 'DELETE');
        alert("Table deleted successfully!");
        fetchAndRenderTables();
        console.log("TABLES: Table deleted successfully.");
    } catch (error) {
        alert("Failed to delete table: " + error.message);
        console.error("TABLES: Error deleting table:", error);
    }
}


// --- Reservation Management (Django DB) ---
const showAddReservationFormBtn = document.getElementById('show-add-reservation-form-btn');
const refreshReservationsBtn = document.getElementById('refresh-reservations-btn');
const addReservationForm = document.getElementById('add-reservation-form');
const newReservationForm = document.getElementById('new-reservation-form');
const cancelReservationFormBtn = document.getElementById('cancel-reservation-form-btn'); // Corrected variable name
const reservationListPanel = document.getElementById('reservation-list-panel');
const reservationCardsGrid = document.querySelector('#reservation-section .reservation-cards-grid');
const reservationDateFilter = document.getElementById('reservation-date-filter');
const reservationStatusFilter = document.getElementById('reservation-status-filter');
const reservationSearchInput = document.getElementById('reservation-search');

let reservations = []; // Local array for reservations

async function fetchAndRenderReservations() {
    const selectedStatus = reservationStatusFilter.value;
    const selectedDate = reservationDateFilter.value;
    const searchTerm = reservationSearchInput.value.toLowerCase();

    let url = '/api/reservations/';
    const params = new URLSearchParams();
    if (selectedStatus !== 'All') {
        params.append('status', selectedStatus);
    }
    if (selectedDate) {
        params.append('date', selectedDate);
    }
    if (searchTerm) {
        params.append('search', searchTerm);
    }
    if (params.toString()) {
        url += `?${params.toString()}`;
    }
    console.log("RESERVATIONS: Fetching and rendering reservations from:", url);

    try {
        // apiCall now handles pagination and returns the 'results' array directly
        reservations = await apiCall(url);
        displayReservations(reservations);
        console.log("RESERVATIONS: Reservations fetched:", reservations);
    } catch (error) {
        console.error("RESERVATIONS: Error fetching reservations from Django backend:", error);
        reservationCardsGrid.innerHTML = '<p style="text-align: center; color: red;">Failed to load reservations.</p>';
    }
}

function renderReservations() {
    console.log("RESERVATIONS: renderReservations called.");
    reservationCardsGrid.innerHTML = '<p style="text-align: center; color: #7f8c8d;">Loading reservations...</p>';
    fetchAndRenderReservations();

    if (window.reservationPollingInterval) {
        clearInterval(window.reservationPollingInterval);
    }
    window.reservationPollingInterval = setInterval(fetchAndRenderReservations, POLLING_INTERVAL);
}

function displayReservations(filteredReservations) {
    console.log("RESERVATIONS: Displaying reservations.");
    reservationCardsGrid.innerHTML = '';
    if (filteredReservations.length === 0) {
        reservationCardsGrid.innerHTML = '<p style="text-align: center; color: #7f8c8d;">No reservations found for the selected criteria.</p>';
        return;
    }

    filteredReservations.forEach(res => {
        const reservationCard = document.createElement('div');
        reservationCard.classList.add('reservation-card', res.status.toLowerCase());
        reservationCard.innerHTML = `
            <h4>Reservation #${res.id}</h4>
            <p><strong>Customer:</strong> ${res.customer_name} (${res.customer_phone})</p>
            <p><strong>Date/Time:</strong> ${res.date}, ${res.time}</p>
            <p><strong>Guests:</strong> ${res.guests}</p>
            <p><strong>Status:</strong> <strong>${res.status}</strong></p>
            ${res.notes ? `<p><strong>Notes:</strong> ${res.notes}</p>` : ''}
            <div class="reservation-actions">
                ${res.status === 'Pending' ? `<button class="action-btn small-btn primary-btn" data-id="${res.id}" data-action="confirm">Confirm</button>` : ''}
                ${res.status === 'Confirmed' ? `<button class="action-btn small-btn primary-btn" data-id="${res.id}" data-action="seat">Mark Seated</button>` : ''}
                <button class="action-btn small-btn" data-id="${res.id}" data-action="edit">Edit</button>
                ${res.status !== 'Cancelled' ? `<button class="action-btn small-btn delete-btn" data-id="${res.id}" data-action="cancel">Cancel</button>` : ''}
            </div>
        `;
        reservationCardsGrid.appendChild(reservationCard);
    });

    reservationCardsGrid.querySelectorAll('.reservation-actions button').forEach(button => {
        button.addEventListener('click', async (event) => {
            const resId = event.target.dataset.id;
            const action = event.target.dataset.action;
            const reservation = reservations.find(r => r.id === parseInt(resId));

            if (!reservation) return;

            console.log(`RESERVATIONS: Reservation action: ${action} for reservation ${resId}`);

            try {
                switch (action) {
                    case 'confirm':
                        await updateReservationStatus(reservation.id, 'Confirmed');
                        break;
                    case 'seat':
                        await updateReservationStatus(reservation.id, 'Seated');
                        break;
                    case 'edit':
                        editReservation(reservation);
                        break;
                    case 'cancel':
                        if (confirm(`Are you sure you want to cancel reservation #${reservation.id}?`)) {
                            await updateReservationStatus(reservation.id, 'Cancelled');
                        }
                        break;
                }
            } catch (error) {
                alert(`Operation failed: ${error.message}`);
                console.error(`RESERVATIONS: Error performing action ${action} on reservation ${resId}:`, error);
            }
        });
    });
}

async function addReservation(e) {
    e.preventDefault();

    const customerName = document.getElementById('res-customer-name').value.trim();
    const customerPhone = document.getElementById('res-customer-phone').value.trim();
    const date = document.getElementById('res-date').value;
    const time = document.getElementById('res-time').value;
    const guests = parseInt(document.getElementById('res-guests').value);
    const notes = document.getElementById('res-notes').value.trim();

    if (!customerName || !customerPhone || !date || !time || isNaN(guests) || guests <= 0) {
        alert("Please fill all required reservation fields correctly.");
        return;
    }
    console.log("RESERVATIONS: Attempting to add reservation:", { customerName, date, time, guests });

    try {
        await apiCall('/api/reservations/', 'POST', {
            customer_name: customerName,
            customer_phone: customerPhone,
            date,
            time,
            guests,
            notes,
            status: 'Pending'
        });
        alert("Reservation added successfully!");
        newReservationForm.reset();
        addReservationForm.style.display = 'none';
        fetchAndRenderReservations();
        console.log("RESERVATIONS: Reservation added successfully.");
    } catch (error) {
        alert("Failed to add reservation: " + error.message);
        console.error("RESERVATIONS: Error adding reservation:", error);
    }
}

async function updateReservationStatus(resId, newStatus) {
    console.log(`RESERVATIONS: Updating reservation ${resId} status to ${newStatus}.`);
    try {
        await apiCall(`/api/reservations/${resId}/`, 'PATCH', { status: newStatus });
        alert(`Reservation status updated to ${newStatus}!`);
        fetchAndRenderReservations();
        console.log("RESERVATIONS: Reservation status updated successfully.");
    }
    catch (error) {
        alert("Failed to update reservation status: " + error.message);
        console.error("RESERVATIONS: Error updating reservation status:", error);
    }
}

function editReservation(reservation) {
    console.log("RESERVATIONS: Editing reservation:", reservation.id);
    addReservationForm.style.display = 'block';
    document.getElementById('res-customer-name').value = reservation.customer_name;
    document.getElementById('res-customer-phone').value = reservation.customer_phone;
    document.getElementById('res-date').value = reservation.date;
    document.getElementById('res-time').value = reservation.time;
    document.getElementById('res-guests').value = reservation.guests;
    document.getElementById('res-notes').value = reservation.notes;

    newReservationForm.onsubmit = async (e) => {
        e.preventDefault();

        const updatedData = {
            customer_name: document.getElementById('res-customer-name').value.trim(),
            customer_phone: document.getElementById('res-customer-phone').value.trim(),
            date: document.getElementById('res-date').value,
            time: document.getElementById('res-time').value,
            guests: parseInt(document.getElementById('res-guests').value),
            notes: document.getElementById('res-notes').value.trim(),
        };

        if (!updatedData.customer_name || !updatedData.customer_phone || !updatedData.date || !updatedData.time || isNaN(updatedData.guests) || updatedData.guests <= 0) {
            alert("Please fill all required reservation fields correctly.");
            return;
        }
        console.log("RESERVATIONS: Attempting to update reservation:", reservation.id, updatedData);

        try {
            await apiCall(`/api/reservations/${reservation.id}/`, 'PUT', updatedData);
            alert("Reservation updated successfully!");
            newReservationForm.reset();
            addReservationForm.style.display = 'none';
            newReservationForm.onsubmit = addReservation; // Reset handler
            fetchAndRenderReservations();
            console.log("RESERVATIONS: Reservation updated successfully.");
        } catch (error) {
            alert("Failed to update reservation: " + error.message);
            console.error("RESERVATIONS: Error updating reservation:", error);
        }
    };
}


// --- Delivery Order Management (Django DB) ---
const showAddDeliveryFormBtn = document.getElementById('show-add-delivery-form-btn');
const refreshDeliveryOrdersBtn = document.getElementById('refresh-delivery-orders-btn');
const addDeliveryOrderForm = document.getElementById('add-delivery-order-form');
const deliveryOrderForm = document.getElementById('delivery-order-form');
const cancelDeliveryFormBtn = document.getElementById('cancel-delivery-form-btn');
const deliveryOrdersList = document.getElementById('delivery-orders-list');
const deliveryOrdersGrid = document.querySelector('#delivery-section .delivery-orders-grid');
const deliveryStatusFilter = document.getElementById('delivery-status-filter');
const deliveryCourierFilter = document.getElementById('delivery-courier-filter');
const deliveryOrderSearchInput = document.getElementById('delivery-order-search');

const deliveryProductList = document.getElementById('delivery-product-list');
const deliveryCartList = document.getElementById('delivery-cart-list');
const deliverySubtotalSpan = document.getElementById('delivery-subtotal');
const deliveryTaxSpan = document.getElementById('delivery-tax');
const deliveryTotalSpan = document.getElementById('delivery-total');
const deliveryCategoriesNav = document.getElementById('delivery-categories-nav');
const deliveryProductSearchInput = document.getElementById('delivery-product-search');

let deliveryCart = [];
let deliveryProducts = [];
let couriers = ['John Doe', 'Jane Smith', 'David Green']; // Mock couriers

async function fetchAndRenderDeliveryOrders() {
    const selectedStatus = deliveryStatusFilter.value;
    const selectedCourier = deliveryCourierFilter.value;
    const searchTerm = deliveryOrderSearchInput.value.toLowerCase();

    let url = '/api/delivery-orders/';
    const params = new URLSearchParams();
    if (selectedStatus !== 'All') {
        params.append('status', selectedStatus);
    }
    if (selectedCourier !== 'All') {
        params.append('courier', selectedCourier);
    }
    if (searchTerm) {
        params.append('search', searchTerm);
    }
    if (params.toString()) {
        url += `?${params.toString()}`;
    }
    console.log("DELIVERY: Fetching and rendering delivery orders from:", url);

    try {
        // apiCall now handles pagination and returns the 'results' array directly
        const fetchedOrders = await apiCall(url);
        displayDeliveryOrders(fetchedOrders);
        console.log("DELIVERY: Delivery orders fetched:", fetchedOrders);
    } catch (error) {
        console.error("DELIVERY: Error fetching delivery orders from Django backend:", error);
        deliveryOrdersGrid.innerHTML = '<p style="text-align: center; color: red;">Failed to load delivery orders.</p>';
    }
}

function renderDeliveryOrders() {
    console.log("DELIVERY: renderDeliveryOrders called.");
    deliveryOrdersGrid.innerHTML = '<p style="text-align: center; color: #7f8c8d;">Loading delivery orders...</p>';
    fetchAndRenderDeliveryOrders();

    if (window.deliveryPollingInterval) {
        clearInterval(window.deliveryPollingInterval);
    }
    window.deliveryPollingInterval = setInterval(fetchAndRenderDeliveryOrders, POLLING_INTERVAL);
}

function loadDeliveryProductSelection(categoryFilter = "All", searchTerm = "") {
    console.log(`DELIVERY: Loading delivery product selection for category: ${categoryFilter}, search: ${searchTerm}`);
    deliveryProductList.innerHTML = "";
    // Ensure products array is up-to-date before using it for delivery product selection
    // This might be redundant if loadInitialData already ran, but safer for direct calls.
    apiCall('/api/products/').then(data => {
        deliveryProducts = data;
        const filteredProducts = deliveryProducts.filter(product => {
            const matchesCategory = (categoryFilter === "All" || product.category_name === categoryFilter);
            const matchesSearch = product.name.toLowerCase().includes(searchTerm.toLowerCase());
            return matchesCategory && matchesSearch;
        });

        if (filteredProducts.length === 0) {
            deliveryProductList.innerHTML = `<p style="text-align: center; color: #7f8c8d; margin-top: 20px;">No products found.</p>`;
            return;
        }

        filteredProducts.forEach(product => {
            const productCard = document.createElement('div');
            productCard.classList.add('product-card');

            const existingCartItem = deliveryCart.find(item => item.id === product.id);

            const displayPrice = formatCurrency(product.price);

            if (existingCartItem) {
                productCard.classList.add('with-quantity');
                productCard.innerHTML = `
                    <img src="${product.image || 'https://placehold.co/120x120/E0E0E0/333333?text=Product'}" alt="${product.name}">
                    <div class="product-info">
                        <h4>${product.name}</h4>
                        <div class="product-details">
                            <span>${product.category_name || 'N/A'}</span>
                        </div>
                        <p class="price">${displayPrice}</p>
                        <div class="quantity-controls">
                            <button class="quantity-minus" data-id="${product.id}" data-cart="delivery">-</button>
                            <span class="quantity">${existingCartItem.quantity}</span>
                            <button class="quantity-plus" data-id="${product.id}" data-cart="delivery">+</button>
                        </div>
                    </div>
                `;
            } else {
                productCard.innerHTML = `
                    <img src="${product.image || 'https://placehold.co/120x120/E0E0E0/333333?text=Product'}" alt="${product.name}">
                    <h4>${product.name}</h4>
                    <div class="product-details">
                        <span>${product.category_name || 'N/A'}</span>
                        </div>
                        <p class="price">${displayPrice}</p>
                        <button class="add-to-dish-btn" data-id="${product.id}" data-cart="delivery" ${product.stock <= 0 ? 'disabled' : ''}>Add To Dish</button>
            `;
            }
            deliveryProductList.appendChild(productCard);
        });
    }).catch(console.error);
}

function addToDeliveryCart(productId, quantityChange = 1) {
    console.log(`DELIVERY: Adding to delivery cart: product ${productId}, change: ${quantityChange}`);
    const product = products.find(p => p.id === productId);
    if (!product) return;

    const existingCartItemIndex = deliveryCart.findIndex(item => item.id === productId);

    if (existingCartItemIndex > -1) {
        const currentCartQuantity = deliveryCart[existingCartItemIndex].quantity;
        const newQuantity = currentCartQuantity + quantityChange;

        if (newQuantity > 0) {
            if (quantityChange > 0 && product.stock < quantityChange) {
                alert(`Not enough stock for ${product.name}! Available: ${product.stock}.`);
                return;
            }
            deliveryCart[existingCartItemIndex].quantity = newQuantity;
            product.stock -= quantityChange;
        } else {
            product.stock += currentCartQuantity;
            deliveryCart.splice(existingCartItemIndex, 1);
        }
    } else if (quantityChange > 0) {
        if (product.stock === 0) {
            alert("Product is out of stock!");
            return;
        }
        deliveryCart.push({ ...product, quantity: 1 });
        product.stock--;
    }
    updateDeliveryCartDisplay();
    loadDeliveryProductSelection(deliveryCategoriesNav.querySelector('.category-btn.active')?.dataset.category || 'All', deliveryProductSearchInput.value);
}

function removeFromDeliveryCart(productId) {
    console.log("DELIVERY: Removing from delivery cart:", productId);
    const itemToRemoveIndex = deliveryCart.findIndex(item => item.id === productId);
    if (itemToRemoveIndex === -1) return;

    const itemToRemove = deliveryCart[itemToRemoveIndex];
    const product = products.find(p => p.id === itemToRemove.id);
    if (product) {
        product.stock += itemToRemove.quantity;
    }

    deliveryCart.splice(itemToRemoveIndex, 1);
    updateDeliveryCartDisplay();
    loadDeliveryProductSelection(deliveryCategoriesNav.querySelector('.category-btn.active')?.dataset.category || 'All', deliveryProductSearchInput.value);
}

function updateDeliveryCartDisplay() {
    console.log("DELIVERY: Updating delivery cart display. Current cart:", deliveryCart);
    deliveryCartList.innerHTML = "";
    let subtotal = 0;

    if (deliveryCart.length === 0) {
        deliveryCartList.innerHTML = `<li style="text-align: center; color: #7f8c8d; padding: 20px;">No items in delivery cart.</li>`;
    } else {
        deliveryCart.forEach((item) => {
            const li = document.createElement('li');
            li.classList.add('cart-item');
            li.innerHTML = `
                <img src="${item.image || 'https://placehold.co/60x60/E0E0E0/333333?text=Item'}" alt="${item.name}" class="cart-item-img">
                <div class="cart-item-details">
                    <span class="cart-item-name">${item.name}</span>
                    <span class="cart-item-price">${formatCurrency(item.price)}</span>
                </div>
                <div class="cart-item-quantity-controls">
                    <button class="quantity-minus" data-id="${item.id}" data-cart="delivery">-</button>
                    <span class="quantity">${item.quantity}</span>
                    <button class="quantity-plus" data-id="${item.id}" data-cart="delivery">+</button>
                </div>
                <button class="cart-item-remove" data-id="${item.id}" data-cart="delivery"><i class="fas fa-times"></i></button>
            `;
            deliveryCartList.appendChild(li);
            subtotal += item.price * item.quantity;
        });
    }

    const tax = subtotal * TAX_RATE;
    const total = subtotal + tax;

    deliverySubtotalSpan.textContent = `KSh ${subtotal.toFixed(2)}`;
    deliveryTaxSpan.textContent = `KSh ${tax.toFixed(2)}`;
    deliveryTotalSpan.textContent = `KSh ${total.toFixed(2)}`;
}

function displayDeliveryOrders(filteredOrders) {
    console.log("DELIVERY: Displaying delivery orders:", filteredOrders);
    deliveryOrdersGrid.innerHTML = '';
    if (filteredOrders.length === 0) {
        deliveryOrdersGrid.innerHTML = '<p style="text-align: center; color: #7f8c8d;">No delivery orders found for the selected criteria.</p>';
        return;
    }

    filteredOrders.forEach(order => {
        const orderCard = document.createElement('div');
        // Use global replace for all spaces
        orderCard.classList.add('delivery-order-card', (order.status || 'unknown').toLowerCase().replace(/ /g, '-'));
        orderCard.innerHTML = `
            <h4>Delivery #${order.id}</h4>
            <p><strong>Customer:</strong> ${order.customer_name} (${order.customer_phone})</p>
            <p><strong>Address:</strong> ${order.address}</p>
            <p><strong>Total:</strong> ${formatCurrency(order.total_amount)}</p>
            <p><strong>Status:</strong> <strong>${order.status || 'N/A'}</strong></p>
            <p><strong>Courier:</strong> ${order.courier || 'Unassigned'}</p>
            ${order.notes ? `<p><strong>Notes:</strong> ${order.notes}</p>` : ''}
            <div class="delivery-actions">
                ${order.status === 'Pending' ? `<button class="action-btn small-btn primary-btn" data-id="${order.id}" data-action="assign-courier">Assign Courier</button>` : ''}
                ${order.status === 'Preparing' ? `<button class="action-btn small-btn primary-btn" data-id="${order.id}" data-action="out-for-delivery">Out for Delivery</button>` : ''}
                ${order.status === 'Out for Delivery' ? `<button class="action-btn small-btn primary-btn" data-id="${order.id}" data-action="delivered">Mark Delivered</button>` : ''}
                <button class="action-btn small-btn" data-id="${order.id}" data-action="view-details">View Details</button>
                ${order.status !== 'Delivered' && order.status !== 'Cancelled' ? `<button class="action-btn small-btn delete-btn" data-id="${order.id}" data-action="cancel">Cancel</button>` : ''}
            </div>
        `;
        deliveryOrdersGrid.appendChild(orderCard);
    });

    deliveryOrdersGrid.querySelectorAll('.delivery-actions button').forEach(button => {
        button.addEventListener('click', async (event) => {
            const orderId = event.target.dataset.id;
            const action = event.target.dataset.action;
            const order = filteredOrders.find(o => o.id === parseInt(orderId));

            if (!order) return;

            console.log(`DELIVERY: Delivery action: ${action} for order ${orderId}`);

            try {
                switch (action) {
                    case 'assign-courier':
                        const selectedCourier = prompt("Assign courier:", couriers[0] || '');
                        if (selectedCourier !== null && selectedCourier.trim() !== '') {
                            await updateDeliveryOrder(order.id, { courier: selectedCourier.trim(), status: 'Preparing' });
                        }
                        break;
                    case 'out-for-delivery':
                        await updateDeliveryOrder(order.id, { status: 'Out for Delivery' });
                        break;
                    case 'delivered':
                        await updateDeliveryOrder(order.id, { status: 'Delivered' });
                        break;
                    case 'view-details':
                        let details = `Order ID: #${order.id}\nCustomer: ${order.customer_name}\nAddress: ${order.address}\nTotal: ${formatCurrency(order.total_amount)}\nStatus: ${order.status}\nCourier: ${order.courier || 'Unassigned'}\nItems:\n`;
                        order.parsed_items.forEach(item => { // Use parsed_items for display
                            details += `  - ${item.quantity}x ${item.product_name} (${formatCurrency(item.price_at_time_of_sale)})\n`;
                        });
                        alert(details);
                        break;
                    case 'cancel':
                        if (confirm(`Are you sure you want to cancel delivery order #${order.id}?`)) {
                            await updateDeliveryOrder(order.id, { status: 'Cancelled' });
                        }
                        break;
                }
            } catch (error) {
                alert(`Operation failed: ${error.message}`);
                console.error("DELIVERY: Error performing action ${action} on delivery order ${orderId}:", error);
            }
        });
    });
}

async function addDeliveryOrder(e) {
    e.preventDefault();

    const customerName = document.getElementById('delivery-customer-name').value.trim();
    const customerPhone = document.getElementById('delivery-customer-phone').value.trim();
    const address = document.getElementById('delivery-address').value.trim();
    const notes = document.getElementById('delivery-notes').value.trim();

    if (!customerName || !customerPhone || !address) {
        alert("Please enter customer name, phone, and delivery address.");
        return;
    }
    if (deliveryCart.length === 0) {
        alert("Please add items to the delivery cart before placing an order.");
        return;
    }

    const totalAmountText = deliveryTotalSpan.textContent;
    const totalAmount = parseFloat(totalAmountText.replace('KSh ', ''));
    if (isNaN(totalAmount) || totalAmount <= 0) {
        alert("Invalid total amount. Please check cart items.");
        return;
    }

    const itemsForBackend = deliveryCart.map(item => ({
        product_id: item.id,
        product_name: item.name,
        quantity: item.quantity,
        price_at_time_of_sale: item.price
    }));

    console.log("DELIVERY: Attempting to add delivery order:", { customerName, address, itemsForBackend, totalAmount });

    try {
        await apiCall('/api/delivery-orders/', 'POST', {
            customer_name: customerName,
            customer_phone: customerPhone,
            address,
            notes,
            items: itemsForBackend, // This is correct for DeliveryOrder (uses `items` field directly)
            total_amount: totalAmount,
            status: 'Pending',
            courier: null
        });

        alert("Delivery order placed successfully!");
        deliveryOrderForm.reset();
        deliveryCart = [];
        updateDeliveryCartDisplay();
        addDeliveryOrderForm.style.display = 'none';
        
        products = await apiCall('/api/products/'); // Refresh products after delivery order (stock might change)
        loadDeliveryProductSelection(deliveryCategoriesNav.querySelector('.category-btn.active')?.dataset.category || 'All', deliveryProductSearchInput.value);
        fetchAndRenderDeliveryOrders();
        console.log("DELIVERY: Delivery order placed successfully.");
    } catch (error) {
        alert("Failed to place delivery order: " + (error.message || error));
        console.error("DELIVERY: Error placing delivery order:", error);
    }
}

async function updateDeliveryOrder(orderId, updates) {
    console.log(`DELIVERY: Updating delivery order ${orderId} with:`, updates);
    try {
        await apiCall(`/api/delivery-orders/${orderId}/`, 'PATCH', updates);
        alert("Delivery order updated successfully!");
        fetchAndRenderDeliveryOrders();
        console.log("DELIVERY: Delivery order updated successfully.");
    } catch (error) {
        alert("Failed to update delivery order: " + (error.message || error));
        console.error("DELIVERY: Error updating delivery order:", error);
    }
}

// Held Order Management (Cashier)
const heldOrdersGrid = document.getElementById('held-orders-grid');
const refreshHeldOrdersBtn = document.getElementById('refresh-held-orders-btn');

async function fetchAndRenderHeldOrders() {
    console.log("HELD_ORDERS: Fetching and rendering held orders.");
    try {
        heldOrders = await apiCall('/api/held-orders/');
        displayHeldOrders(heldOrders);
        console.log("HELD_ORDERS: Held orders fetched:", heldOrders);
    } catch (error) {
        console.error("HELD_ORDERS: Error fetching held orders from Django backend:", error);
        if (heldOrdersGrid) {
             heldOrdersGrid.innerHTML = '<p style="text-align: center; color: red;">Failed to load held orders.</p>';
        }
    }
}

function renderHeldOrders() {
    console.log("HELD_ORDERS: renderHeldOrders called.");
    if (heldOrdersGrid) {
        heldOrdersGrid.innerHTML = '<p style="text-align: center; color: #7f8c8d;">Loading held orders...</p>';
    }
    fetchAndRenderHeldOrders();

    if (window.heldOrderPollingInterval) {
        clearInterval(window.heldOrderPollingInterval);
    }
    window.heldOrderPollingInterval = setInterval(fetchAndRenderHeldOrders, POLLING_INTERVAL);
}

function displayHeldOrders(filteredHeldOrders) {
    console.log("HELD_ORDERS: Displaying held orders.");
    if (!heldOrdersGrid) return;

    heldOrdersGrid.innerHTML = '';
    if (filteredHeldOrders.length === 0) {
        heldOrdersGrid.innerHTML = '<p style="text-align: center; color: #7f8c8d;">No held orders found.</p>';
        return;
    }

    filteredHeldOrders.forEach(order => {
        const orderCard = document.createElement('div');
        orderCard.classList.add('held-order-card', (order.status || 'unknown').toLowerCase().replace(/ /g, '-'));
        
        // Ensure parsed_items is an array before mapping
        const itemsSummary = Array.isArray(order.parsed_items) ? order.parsed_items.map(item => `${item.quantity}x ${item.product_name}`).join(', ') : 'No items';

        orderCard.innerHTML = `
            <h4>Held Order #${order.id}</h4>
            <p><strong>Customer:</strong> ${order.customer_name || 'N/A'} (${order.customer_phone || 'N/A'})</p>
            <p><strong>Total:</strong> ${formatCurrency(order.total_amount)}</p>
            <p><strong>Items:</strong> ${itemsSummary}</p>
            <p><strong>Status:</strong> <strong>${order.status || 'N/A'}</strong></p>
            <p><strong>Held At:</strong> ${new Date(order.held_at).toLocaleString()}</p>
            <div class="held-order-actions">
                ${order.status === 'Held' ? `<button class="action-btn small-btn primary-btn" data-id="${order.id}" data-action="recall">Recall</button>` : ''}
                ${order.status === 'Held' || order.status === 'Recalled' ? `<button class="action-btn small-btn" data-id="${order.id}" data-action="complete">Mark Completed</button>` : ''}
                ${order.status === 'Held' || order.status === 'Recalled' ? `<button class="action-btn small-btn delete-btn" data-id="${order.id}" data-action="cancel">Cancel</button>` : ''}
                <button class="action-btn small-btn delete-btn" data-id="${order.id}" data-action="delete">Delete</button>
            </div>
        `;
        heldOrdersGrid.appendChild(orderCard);
    });

    heldOrdersGrid.querySelectorAll('.held-order-actions button').forEach(button => {
        button.addEventListener('click', async (event) => {
            const orderId = event.target.dataset.id;
            const action = event.target.dataset.action;
            const heldOrder = heldOrders.find(o => o.id === parseInt(orderId));

            if (!heldOrder) return;

            console.log(`HELD_ORDERS: Action: ${action} for held order ${orderId}`);

            try {
                switch (action) {
                    case 'recall':
                        await recallHeldOrder(heldOrder.id);
                        break;
                    case 'complete':
                        if (confirm(`Are you sure you want to mark held order #${heldOrder.id} as completed?`)) {
                            await completeHeldOrder(heldOrder.id);
                        }
                        break;
                    case 'cancel':
                        if (confirm(`Are you sure you want to cancel held order #${heldOrder.id}?`)) {
                            await cancelHeldOrder(heldOrder.id);
                        }
                        break;
                    case 'delete':
                        if (confirm(`Are you sure you want to permanently delete held order #${heldOrder.id}? This cannot be undone.`)) {
                            await deleteHeldOrder(heldOrder.id);
                        }
                        break;
                }
            } catch (error) {
                alert(`Operation failed: ${error.message}`);
                console.error(`HELD_ORDERS: Error performing action ${action} on held order ${orderId}:`, error);
            }
        });
    });
}

async function recallHeldOrder(heldOrderId) {
    console.log("HELD_ORDERS: Recalling held order:", heldOrderId);
    try {
        const response = await apiCall(`/api/held-orders/${heldOrderId}/recall/`, 'POST');
        alert(response.message);
        
        // Populate the main sales cart with recalled items
        cart = response.items.map(item => ({
            id: item.product_id, // Use product_id from held order item
            name: item.product_name,
            price: item.price,
            quantity: item.quantity,
            // Ensure product image is available for display in main cart
            image: products.find(p => p.id === item.product_id)?.image || 'https://placehold.co/120x120/E0E0E0/333333?text=Product'
        }));

        // Set customer name and phone in the main sales section
        if (customerNameInputCashier) customerNameInputCashier.value = response.customer_name || '';
        if (customerPhoneInputCashier) customerPhoneInputCashier.value = response.customer_phone || '';

        updateCartDisplay(false); // Update cashier cart display
        loadProductsForSale(false, currentCategory, productSearchInputCashier?.value || ''); // Refresh product cards

        // Re-fetch held orders to update their status (e.g., from 'Held' to 'Recalled')
        fetchAndRenderHeldOrders();
        
        // Switch to the sales section after recalling
        showCashierPage('sales-section-cashier');

        console.log("HELD_ORDERS: Held order recalled and cart populated.");
    } catch (error) {
        alert("Failed to recall held order: " + (error.message || error));
        console.error("HELD_ORDERS: Error recalling held order:", error);
    }
}

async function completeHeldOrder(heldOrderId) {
    console.log("HELD_ORDERS: Marking held order as completed:", heldOrderId);
    try {
        const response = await apiCall(`/api/held-orders/${heldOrderId}/complete/`, 'POST');
        alert(response.message);
        fetchAndRenderHeldOrders();
        console.log("HELD_ORDERS: Held order marked completed.");
    } catch (error) {
        alert("Failed to mark held order as completed: " + (error.message || error));
        console.error("HELD_ORDERS: Error marking held order completed:", error);
    }
}

async function cancelHeldOrder(heldOrderId) {
    console.log("HELD_ORDERS: Marking held order as cancelled:", heldOrderId);
    try {
        const response = await apiCall(`/api/held-orders/${heldOrderId}/cancel/`, 'POST');
        alert(response.message);
        fetchAndRenderHeldOrders();
        console.log("HELD_ORDERS: Held order marked cancelled.");
    } catch (error) {
        alert("Failed to mark held order as cancelled: " + (error.message || error));
        console.error("HELD_ORDERS: Error marking held order cancelled:", error);
    }
}

async function deleteHeldOrder(heldOrderId) {
    if (!confirm("Are you sure you want to permanently delete this held order? This action cannot be undone.")) {
        return;
    }
    console.log("HELD_ORDERS: Deleting held order:", heldOrderId);
    try {
        await apiCall(`/api/held-orders/${heldOrderId}/`, 'DELETE');
        alert("Held order deleted successfully!");
        fetchAndRenderHeldOrders();
        console.log("HELD_ORDERS: Held order deleted.");
    } catch (error) {
        alert("Failed to delete held order: " + (error.message || error));
        console.error("HELD_ORDERS: Error deleting held order:", error);
    }
}


// --- Event Listeners and Initial Load ---
document.addEventListener("DOMContentLoaded", () => {
    console.log("APP_INIT: DOMContentLoaded fired. Initializing event listeners.");

    const loginForm = document.getElementById("loginForm");
    if (loginForm) {
        loginForm.addEventListener("submit", loginUser);
        console.log("APP_INIT: Login form event listener added.");
    }

    const registerForm = document.getElementById("registerForm");
    if (registerForm) {
        registerForm.addEventListener("submit", registerUser);
        console.log("APP_INIT: Register form event listener added.");
    }

    // Call checkAuthAndLoadData immediately when DOM is ready
    checkAuthAndLoadData(); 

    const currentPath = window.location.pathname;
    console.log("APP_INIT: Current window path:", currentPath);

    // Conditional setup for admin dashboard elements
    if (currentPath === '/' || currentPath.includes('index.html')) {
        console.log("APP_INIT: Setting up Admin dashboard event listeners.");
        const productForm = document.getElementById("product-form");
        if (productForm) productForm.addEventListener("submit", addProduct);

        const supplierForm = document.getElementById("supplier-form");
        if (supplierForm) supplierForm.addEventListener("submit", addSupplier);

        const categoryForm = document.getElementById("category-form");
        if (categoryForm) categoryForm.addEventListener("submit", addCategory);

        const stockThresholdInput = document.getElementById("stock-threshold");
        if (stockThresholdInput) {
            stockThresholdInput.addEventListener('change', renderInventory);
        }

        if (productListAdminSales) {
            productListAdminSales.addEventListener('click', (event) => {
                const target = event.target;
                if (target.classList.contains('add-to-dish-btn')) {
                    const productId = parseInt(target.dataset.id);
                    addToCart(productId, 1);
                } else if (target.classList.contains('quantity-plus')) {
                    const productId = parseInt(target.dataset.id);
                    addToCart(productId, 1);
                } else if (target.classList.contains('quantity-minus')) {
                    const productId = parseInt(target.dataset.id);
                    addToCart(productId, -1);
                }
            });
        }
        if (cartListAdminSales) {
            cartListAdminSales.addEventListener('click', (event) => {
                const target = event.target;
                if (target.classList.contains('quantity-plus')) {
                    const productId = parseInt(target.dataset.id);
                    addToCart(productId, 1);
                } else if (target.classList.contains('quantity-minus')) {
                    const productId = parseInt(target.dataset.id);
                    addToCart(productId, -1);
                } else if (target.classList.contains('cart-item-remove') || target.closest('.cart-item-remove')) {
                    const productId = parseInt(target.closest('.cart-item-remove').dataset.id);
                    removeFromCart(productId);
                }
            });
        }

        const adminCheckoutBtn = document.getElementById('checkout-btn');
        if (adminCheckoutBtn) {
            adminCheckoutBtn.addEventListener('click', checkoutAdminSales);
        }

        const clearCartBtnAdmin = document.querySelector('#sales .clear-cart-btn');
        if (clearCartBtnAdmin) {
            clearCartBtnAdmin.addEventListener('click', () => clearCart(true));
        }
        const holdOrderBtnAdmin = document.querySelector('#sales .hold-order-btn');
        if (holdOrderBtnAdmin) {
            holdOrderBtnAdmin.addEventListener('click', () => {
                alert("Order held! (Functionality to save held orders needs to be implemented)");
            });
        }

        const productSearchInputAdminSalesEl = document.getElementById('product-search-admin');
        if (productSearchInputAdminSalesEl) {
            productSearchInputAdminSalesEl.addEventListener('keyup', () => {
                loadProductsForSale(true, currentCategory, productSearchInputAdminSalesEl.value);
            });
        }

        paymentMethodBtnsAdminSales.forEach(button => {
            button.addEventListener('click', () => {
                paymentMethodBtnsAdminSales.forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');
                const selectedMethod = button.textContent.trim();
            });
        });
    }

    // Conditional setup for cashier dashboard elements
    if (currentPath.includes('/cashier/')) {
        console.log("APP_INIT: Setting up Cashier dashboard event listeners.");
        if (productListCashier) {
            productListCashier.addEventListener('click', (event) => {
                const target = event.target;
                if (target.classList.contains('add-to-dish-btn')) {
                    const productId = parseInt(target.dataset.id);
                    addToCart(productId, 1);
                } else if (target.classList.contains('quantity-plus')) {
                    const productId = parseInt(target.dataset.id);
                    addToCart(productId, 1);
                } else if (target.classList.contains('quantity-minus')) {
                    const productId = parseInt(target.dataset.id);
                    addToCart(productId, -1);
                }
            });
        }

        if (cartListCashier) {
            cartListCashier.addEventListener('click', (event) => {
                const target = event.target;
                if (target.classList.contains('quantity-plus')) {
                    const productId = parseInt(target.dataset.id);
                    addToCart(productId, 1);
                } else if (target.classList.contains('quantity-minus')) {
                    const productId = parseInt(target.dataset.id);
                    addToCart(productId, -1);
                } else if (target.classList.contains('cart-item-remove') || target.closest('.cart-item-remove')) {
                    const productId = parseInt(target.closest('.cart-item-remove').dataset.id);
                    removeFromCart(productId);
                }
            });
        }

        const cashierCheckoutBtn = document.getElementById('cashier-checkout-btn');
        if (cashierCheckoutBtn) {
            cashierCheckoutBtn.addEventListener('click', checkoutCashier);
        }

        if (productSearchInputCashier) {
            productSearchInputCashier.addEventListener('keyup', () => {
                loadProductsForSale(false, currentCategory, productSearchInputCashier.value);
            });
        }

        paymentMethodBtnsCashier.forEach(button => {
            button.addEventListener('click', () => {
                paymentMethodBtnsCashier.forEach(btn => btn.classList.remove('active'));
                button.classList.add('active');
                selectedPaymentMethod = button.textContent.trim(); // Update global selectedPaymentMethod
            });
        });

        if (clearCartBtnCashier) {
            clearCartBtnCashier.addEventListener('click', () => clearCart(false));
        }
        if (holdOrderBtnCashier) {
            holdOrderBtnCashier.addEventListener('click', holdCurrentOrder); // Call holdCurrentOrder
        }
        if (refreshHeldOrdersBtn) { // Held Orders refresh button
            refreshHeldOrdersBtn.addEventListener('click', fetchAndRenderHeldOrders);
        }


        const themeRadios = document.querySelectorAll('input[name="theme"]');
        themeRadios.forEach(radio => {
            radio.addEventListener('change', () => {
                applyUISettings({ theme: radio.value });
            });
        });

        const fontSizeRadios = document.querySelectorAll('input[name="font-size"]');
        fontSizeRadios.forEach(radio => {
            radio.addEventListener('change', () => {
                applyUISettings({ fontSize: radio.value });
            });
        });

        const accentColorPicker = document.getElementById('accent-color-picker');
        if (accentColorPicker) {
            accentColorPicker.addEventListener('input', () => {
                applyUISettings({ accentColor: accentColorPicker.value });
            });
        }

        const saveSettingsBtn = document.getElementById('save-ui-settings-btn');
        if (saveSettingsBtn) {
            saveSettingsBtn.addEventListener('click', saveUISettings);
        }

        const resetSettingsBtn = document.getElementById('reset-ui-settings-btn');
        if (resetSettingsBtn) {
            resetSettingsBtn.addEventListener('click', resetUISettings);
        }

        const generateReportBtn = document.getElementById('generate-report-btn');
        if (generateReportBtn) {
            generateReportBtn.addEventListener('click', renderAccountingSummary);
        }
        const exportReportBtn = document.getElementById('export-report-btn');
        if (exportReportBtn) {
            exportReportBtn.addEventListener('click', exportAccountingReport);
        }
        const reportStartDateInput = document.getElementById('report-start-date');
        const reportEndDateInput = document.getElementById('report-end-date');
        if (reportStartDateInput) reportStartDateInput.addEventListener('change', renderAccountingSummary);
        if (reportEndDateInput) reportEndDateInput.addEventListener('change', renderAccountingSummary);

        if (addTableBtn) addTableBtn.addEventListener('click', () => tableFormModal.style.display = 'flex');
        if (closeTableModalBtn) closeTableModalBtn.addEventListener('click', () => tableFormModal.style.display = 'none');
        if (newTableForm) newTableForm.addEventListener('submit', addTable);
        if (refreshTablesBtn) refreshTablesBtn.addEventListener('click', fetchAndRenderTables);

        if (showAddReservationFormBtn) showAddReservationFormBtn.addEventListener('click', () => {
            addReservationForm.style.display = 'block';
            newReservationForm.reset();
            newReservationForm.onsubmit = addReservation;
        });
        if (cancelReservationFormBtn) cancelReservationFormBtn.addEventListener('click', () => addReservationForm.style.display = 'none');
        if (refreshReservationsBtn) refreshReservationsBtn.addEventListener('click', fetchAndRenderReservations);
        if (reservationDateFilter) reservationDateFilter.addEventListener('change', fetchAndRenderReservations);
        if (reservationStatusFilter) reservationStatusFilter.addEventListener('change', fetchAndRenderReservations);
        if (reservationSearchInput) reservationSearchInput.addEventListener('keyup', fetchAndRenderReservations);


        if (showAddDeliveryFormBtn) showAddDeliveryFormBtn.addEventListener('click', () => {
            addDeliveryOrderForm.style.display = 'block';
            deliveryOrderForm.reset();
            deliveryCart = [];
            updateDeliveryCartDisplay();
            loadDeliveryProductSelection('All', '');
        });
        if (cancelDeliveryFormBtn) cancelDeliveryFormBtn.addEventListener('click', () => addDeliveryOrderForm.style.display = 'none');
        if (refreshDeliveryOrdersBtn) refreshDeliveryOrdersBtn.addEventListener('click', fetchAndRenderDeliveryOrders);
        if (deliveryStatusFilter) deliveryStatusFilter.addEventListener('change', fetchAndRenderDeliveryOrders);
        if (deliveryCourierFilter) deliveryCourierFilter.addEventListener('change', fetchAndRenderDeliveryOrders);
        if (deliveryOrderSearchInput) deliveryOrderSearchInput.addEventListener('keyup', fetchAndRenderDeliveryOrders);
        if (deliveryOrderForm) deliveryOrderForm.addEventListener('submit', addDeliveryOrder);

        if (deliveryProductList) {
            deliveryProductList.addEventListener('click', (event) => {
                const target = event.target;
                if (target.classList.contains('add-to-dish-btn') && target.dataset.cart === 'delivery') {
                    const productId = parseInt(target.dataset.id);
                    addToDeliveryCart(productId, 1);
                } else if (target.classList.contains('quantity-plus') && target.dataset.cart === 'delivery') {
                    const productId = parseInt(target.dataset.id);
                    addToDeliveryCart(productId, 1);
                } else if (target.classList.contains('quantity-minus') && target.dataset.cart === 'delivery') {
                    const productId = parseInt(target.dataset.id);
                    addToDeliveryCart(productId, -1);
                }
            });
        }
        if (deliveryCartList) {
            deliveryCartList.addEventListener('click', (event) => {
                const target = event.target;
                if (target.classList.contains('quantity-plus') && target.dataset.cart === 'delivery') {
                    const productId = parseInt(target.dataset.id);
                    addToDeliveryCart(productId, 1);
                } else if (target.classList.contains('quantity-minus') && target.dataset.cart === 'delivery') {
                    const productId = parseInt(target.dataset.id);
                    addToDeliveryCart(productId, -1);
                } else if (target.classList.contains('cart-item-remove') && target.dataset.cart === 'delivery') {
                    const productId = parseInt(target.closest('.cart-item-remove').dataset.id);
                    removeFromDeliveryCart(productId);
                }
            });
        }
        if (deliveryProductSearchInput) {
            deliveryProductSearchInput.addEventListener('keyup', () => {
                const activeCategory = deliveryCategoriesNav.querySelector('.category-btn.active')?.dataset.category || 'All';
                loadDeliveryProductSelection(activeCategory, deliveryProductSearchInput.value);
            });
        }

        // Mpesa Modal Event Listeners
        if (mpesaCloseModalBtn) {
            mpesaCloseModalBtn.addEventListener('click', () => {
                mpesaPaymentModal.style.display = 'none';
            });
        }
    }
});
