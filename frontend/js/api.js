const API_BASE_URL = "https://zenwork-app.onrender.com/api/v1";

const __zenGetCache = new Map();
const __zenInFlight = new Map();
const ZEN_CLIENT_TTL_MS = 25000;

function setAuthToken(token) {
    sessionStorage.setItem("zenwork_token", token);
}

function getAuthToken() {
    return sessionStorage.getItem("zenwork_token");
}

function clearClientApiCache() {
    __zenGetCache.clear();
}

function logout() {
    clearClientApiCache();
    sessionStorage.removeItem("zenwork_token");
    sessionStorage.removeItem("zenwork_user");
    localStorage.removeItem("zenwork_token");
    localStorage.removeItem("zenwork_user");
    window.location.href = "login.html";
}

async function apiRequest(endpoint, method = "GET", body = null, isFormData = false) {
    const upperMethod = String(method || "GET").toUpperCase();
    const token = getAuthToken();

    if (upperMethod !== "GET") {
        clearClientApiCache();
    } else if (token && !endpoint.includes("/me/today")) {
        const cacheKey = `${token.slice(-12)}:${endpoint}`;
        const hit = __zenGetCache.get(cacheKey);
        if (hit && Date.now() - hit.ts < ZEN_CLIENT_TTL_MS) {
            return structuredClone ? structuredClone(hit.data) : JSON.parse(JSON.stringify(hit.data));
        }
        if (__zenInFlight.has(cacheKey)) {
            const shared = await __zenInFlight.get(cacheKey);
            return structuredClone ? structuredClone(shared) : JSON.parse(JSON.stringify(shared));
        }
    }

    const headers = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    if (!isFormData && body) headers["Content-Type"] = "application/json";

    const config = { method: upperMethod, headers };
    if (body) config.body = isFormData ? body : JSON.stringify(body);

    const execFetch = async () => {
        const maxRetries = upperMethod === "GET" ? 1 : 0;
        let lastErr = null;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                const response = await fetch(`${API_BASE_URL}${endpoint}`, config);
                if (response.status === 401 && !endpoint.includes("/login")) {
                    logout();
                    return null;
                }
                if ([502, 503, 504].includes(response.status) && attempt < maxRetries) {
                    await new Promise(r => setTimeout(r, 450));
                    continue;
                }
                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.detail || "Something went wrong");
                }
                return data;
            } catch (error) {
                lastErr = error;
                if (attempt < maxRetries) {
                    await new Promise(r => setTimeout(r, 450));
                    continue;
                }
                throw error;
            }
        }
        throw lastErr;
    };

    if (upperMethod === "GET" && token) {
        const cacheKey = `${token.slice(-12)}:${endpoint}`;
        const promise = execFetch().then(data => {
            if (data !== null) {
                __zenGetCache.set(cacheKey, { ts: Date.now(), data });
            }
            return data;
        }).finally(() => {
            __zenInFlight.delete(cacheKey);
        });
        __zenInFlight.set(cacheKey, promise);
        const res = await promise;
        return res && typeof res === "object"
            ? (structuredClone ? structuredClone(res) : JSON.parse(JSON.stringify(res)))
            : res;
    }

    return await execFetch();
}
