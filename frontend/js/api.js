function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem("zenwork_token", token);
      localStorage.setItem("access_token", token);
      sessionStorage.setItem("zenwork_token", token);
      sessionStorage.setItem("access_token", token);
    } else {
      localStorage.removeItem("zenwork_token");
      localStorage.removeItem("access_token");
      sessionStorage.removeItem("zenwork_token");
      sessionStorage.removeItem("access_token");
    }
  } catch (_) {}
}

function getAuthToken() {
  try {
    const token =
      localStorage.getItem("zenwork_token") ||
      localStorage.getItem("access_token") ||
      sessionStorage.getItem("zenwork_token") ||
      sessionStorage.getItem("access_token") ||
      "";
    if (token) {
      localStorage.setItem("zenwork_token", token);
      localStorage.setItem("access_token", token);
      sessionStorage.setItem("zenwork_token", token);
      sessionStorage.setItem("access_token", token);
    }
    return token || null;
  } catch (_) {
    return null;
  }
}

function logout() {
  try {
    localStorage.removeItem("zenwork_token");
    localStorage.removeItem("access_token");
    localStorage.removeItem("zenwork_user");
    sessionStorage.removeItem("zenwork_token");
    sessionStorage.removeItem("access_token");
    sessionStorage.removeItem("zenwork_user");
  } catch (_) {}
  window.location.href = "login.html";
}

const API_BASE_URL = "https://zenwork-app.onrender.com/api/v1";

const __zenGetCache = new Map();
const __zenInFlight = new Map();
const ZEN_CLIENT_TTL_MS = 25000;

function clearClientApiCache() {
    __zenGetCache.clear();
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

// === ZEN_SAFE_API_WRAPPER_START ===
(() => {
  if (window.__zenSafeApiWrapperInstalled) return;
  window.__zenSafeApiWrapperInstalled = true;

  const CACHE_KEY = "zenwork_org_tree_cache_v1";

  function readOrgCache() {
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.data || (Date.now() - (parsed.ts || 0)) > 15 * 60 * 1000) {
        return null;
      }
      return parsed.data;
    } catch (_) {
      return null;
    }
  }

  function writeOrgCache(data) {
    try {
      if (data) {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
      }
    } catch (_) {}
  }

  const origApiRequest = window.apiRequest;
  if (typeof origApiRequest === "function") {
    window.apiRequest = async function (...args) {
      const path = String(args[0] || "");
      const isOrgTree = path.includes("/users/org-tree");
      const maxAttempts = 3;
      let lastErr = null;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const res = await origApiRequest.apply(this, args);
          if (isOrgTree && res) {
            writeOrgCache(res);
          }
          return res;
        } catch (err) {
          lastErr = err;
          const msg = String(err && err.message ? err.message : err);
          const isTransient =
            msg.includes("Failed to fetch") ||
            msg.includes("NetworkError") ||
            msg.includes("Load failed") ||
            msg.includes("502") ||
            msg.includes("503") ||
            msg.includes("504");
          if (!isTransient || attempt === maxAttempts) break;
          await new Promise((r) => setTimeout(r, attempt * 1100));
        }
      }

      if (isOrgTree) {
        const cached = readOrgCache();
        if (cached) return cached;
      }
      throw lastErr;
    };
  }
})();
// === ZEN_SAFE_API_WRAPPER_END ===
