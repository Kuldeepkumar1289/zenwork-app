const API_BASE_URL = "https://zenwork-app.onrender.com/api/v1";

// Per-tab Token management (keeps each browser tab's login session separate)
function setAuthToken(token) {
    sessionStorage.setItem("zenwork_token", token);
}

function getAuthToken() {
    return sessionStorage.getItem("zenwork_token");
}

function logout() {
    sessionStorage.removeItem("zenwork_token");
    sessionStorage.removeItem("zenwork_user");
    localStorage.removeItem("zenwork_token");
    localStorage.removeItem("zenwork_user");
    window.location.href = "login.html";
}

// Universal Fetch Wrapper
async function apiRequest(endpoint, method = "GET", body = null, isFormData = false) {
    const token = getAuthToken();
    const headers = {};

    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    if (!isFormData && body) {
        headers["Content-Type"] = "application/json";
    }

    const config = {
        method,
        headers,
    };

    if (body) {
        config.body = isFormData ? body : JSON.stringify(body);
    }

    const maxRetries = (!method || method.toUpperCase() === "GET") ? 3 : 1;
    let lastError = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const response = await fetch(`${API_BASE_URL}${endpoint}`, config);

            if (response.status === 401 && !endpoint.includes("/login")) {
                logout();
                return null;
            }

            if ([502, 503, 504].includes(response.status) && attempt < maxRetries) {
                await new Promise(r => setTimeout(r, 900 * (attempt + 1)));
                continue;
            }

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.detail || "Something went wrong");
            }
            return data;
        } catch (error) {
            lastError = error;
            const isNetworkErr = error instanceof TypeError || /failed to fetch|network/i.test(error.message || "");
            if (isNetworkErr && attempt < maxRetries) {
                await new Promise(r => setTimeout(r, 900 * (attempt + 1)));
                continue;
            }
            console.error(`API Error [${endpoint}]:`, error.message);
            throw error;
        }
    }
    throw lastError;
}


async function fetchWithRetry(url, options, retries = 1) {
    try {
        return await fetch(url, options);
    } catch (err) {
        if (retries > 0 && err.name === "TypeError") {
            await new Promise(r => setTimeout(r, 600));
            return fetchWithRetry(url, options, retries - 1);
        }
        throw err;
    }
}