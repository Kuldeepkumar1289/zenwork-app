import hashlib
import json
import os
import time
from typing import Optional, Tuple

try:
    import redis
except ImportError:
    redis = None

REDIS_URL = os.getenv("REDIS_URL", "").strip()
_redis_client = None
_redis_disabled_until = 0.0
_mem_store = {}
_mem_version = 1


def get_redis():
    global _redis_client, _redis_disabled_until
    if not REDIS_URL or redis is None:
        return None
    if time.time() < _redis_disabled_until:
        return None
    if _redis_client is None:
        try:
            _redis_client = redis.from_url(
                REDIS_URL,
                decode_responses=True,
                socket_connect_timeout=1.5,
                socket_timeout=1.5,
            )
            _redis_client.ping()
        except Exception:
            _redis_client = None
            _redis_disabled_until = time.time() + 30.0
            return None
    return _redis_client


def get_cache_version() -> int:
    global _redis_disabled_until
    r = get_redis()
    if r is not None:
        try:
            val = r.get("zen:cache:ver")
            if val is None:
                r.set("zen:cache:ver", 1)
                return 1
            return int(val)
        except Exception:
            _redis_disabled_until = time.time() + 30.0
    return _mem_version


def bump_cache_version() -> None:
    global _mem_version, _redis_disabled_until
    _mem_version += 1
    _mem_store.clear()
    r = get_redis()
    if r is not None:
        try:
            r.incr("zen:cache:ver")
        except Exception:
            _redis_disabled_until = time.time() + 30.0


def build_cache_key(auth_header: str, path: str, query: str) -> str:
    ver = get_cache_version()
    token_hash = hashlib.sha256((auth_header or "anon").encode("utf-8")).hexdigest()[:16]
    raw_route = f"{path}?{query}" if query else path
    return f"zen:v{ver}:{token_hash}:{raw_route}"


def get_cached_response(key: str) -> Optional[Tuple[dict, str]]:
    global _redis_disabled_until
    r = get_redis()
    if r is not None:
        try:
            raw = r.get(key)
            if raw:
                return json.loads(raw), "HIT-REDIS"
        except Exception:
            _redis_disabled_until = time.time() + 30.0

    item = _mem_store.get(key)
    if item:
        exp, payload = item
        if time.time() < exp:
            return payload, "HIT-MEM"
        _mem_store.pop(key, None)
    return None


def set_cached_response(key: str, status_code: int, body_text: str, media_type: str, ttl: int) -> None:
    global _redis_disabled_until
    payload = {
        "status_code": status_code,
        "body": body_text,
        "media_type": media_type or "application/json",
    }
    r = get_redis()
    if r is not None:
        try:
            r.setex(key, ttl, json.dumps(payload))
            return
        except Exception:
            _redis_disabled_until = time.time() + 30.0

    if len(_mem_store) > 500:
        _mem_store.clear()
    _mem_store[key] = (time.time() + ttl, payload)


def ttl_for_path(path: str) -> int:
    if "/users/org-tree" in path:
        return 60
    if "/users/me" in path:
        return 45
    if "/analytics/" in path:
        return 30
    if "/tasks" in path:
        return 20
    if "/attendance/team/live-status" in path:
        return 15
    if "/attendance/" in path:
        return 20
    if "/queries" in path or "/events" in path or "/communications" in path:
        return 20
    return 15
