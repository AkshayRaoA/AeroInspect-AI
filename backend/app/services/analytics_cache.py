
# ============================================================
# AEROINSPECT AI
# REDIS ANALYTICS CACHE + AUTOMATIC INVALIDATION
# ============================================================

import json
import logging
import os

from functools import lru_cache

import redis

from redis.exceptions import RedisError

from sqlalchemy import event
from sqlalchemy.orm import Session as ORMSession

from ..models import (
    Inspection,
    InspectionImage,
    ImageAnalysis,
    ImageDetection,
)


# ============================================================
# LOGGING
# ============================================================

logger = logging.getLogger(__name__)


# ============================================================
# CONFIGURATION
# ============================================================

REDIS_URL = os.getenv(
    "REDIS_URL",
    "redis://127.0.0.1:6379/0",
)

CACHE_TTL = 60

CACHE_PREFIX = "aeroinspect:analytics:v1"

VERSION_KEY = "aeroinspect:analytics:version"

INVALIDATION_FLAG = "aeroinspect_analytics_changed"


# These models contribute to the analytics dashboard.
WATCHED_MODELS = (
    Inspection,
    InspectionImage,
    ImageAnalysis,
    ImageDetection,
)


# ============================================================
# REDIS CONNECTION
# ============================================================

@lru_cache(maxsize=1)
def get_redis_client():

    return redis.Redis.from_url(
        REDIS_URL,
        protocol=2,
        decode_responses=True,
        socket_connect_timeout=2,
        socket_timeout=2,
        retry_on_timeout=False,
    )


# ============================================================
# CONNECTION TEST
# ============================================================

def redis_health_check() -> bool:

    try:
        return bool(get_redis_client().ping())

    except RedisError:
        return False


# ============================================================
# GENERATE VERSIONED CACHE KEY
# ============================================================

def get_cache_key(days: int) -> str:

    client = get_redis_client()

    version = client.get(VERSION_KEY) or "0"

    return (
        f"{CACHE_PREFIX}:"
        f"{version}:days:{days}"
    )


# ============================================================
# READ ANALYTICS FROM REDIS
# ============================================================

def get_cached_analytics(days: int):

    try:

        client = get_redis_client()

        cache_key = get_cache_key(days)

        cached_data = client.get(cache_key)

        if cached_data is None:
            return None

        return json.loads(cached_data)

    except (RedisError, ValueError, TypeError) as error:

        logger.warning(
            "Redis cache read failed: %s",
            error,
        )

        # PostgreSQL calculations can still run.
        return None


# ============================================================
# SAVE ANALYTICS TO REDIS
# ============================================================

def save_cached_analytics(
    days: int,
    data: dict,
) -> bool:

    try:

        client = get_redis_client()

        cache_key = get_cache_key(days)

        serialized_data = json.dumps(
            data,
            allow_nan=False,
        )

        client.setex(
            cache_key,
            CACHE_TTL,
            serialized_data,
        )

        return True

    except (RedisError, ValueError, TypeError) as error:

        logger.warning(
            "Redis cache write failed: %s",
            error,
        )

        return False


# ============================================================
# INVALIDATE OLD CACHED ANALYTICS
# ============================================================

def invalidate_analytics_cache() -> bool:

    try:

        client = get_redis_client()

        # Increment the version number.
        #
        # Future requests now use a different key.
        # Existing keys expire automatically.

        new_version = client.incr(
            VERSION_KEY
        )

        logger.info(
            "Analytics cache invalidated. Version: %s",
            new_version,
        )

        return True

    except RedisError as error:

        logger.warning(
            "Redis invalidation failed: %s",
            error,
        )

        return False


# ============================================================
# DETECT DATABASE CHANGES
# ============================================================

@event.listens_for(ORMSession, "after_flush")
def detect_analytics_changes(
    session,
    flush_context,
):

    # Check inserted, updated and deleted objects.
    changed_objects = (
        list(session.new)
        + list(session.dirty)
        + list(session.deleted)
    )

    for obj in changed_objects:

        if isinstance(obj, WATCHED_MODELS):

            # Mark the transaction for cache invalidation.
            # Do not invalidate before the database commit.

            session.info[INVALIDATION_FLAG] = True

            break


# ============================================================
# INVALIDATE AFTER SUCCESSFUL COMMIT
# ============================================================

@event.listens_for(ORMSession, "after_commit")
def invalidate_after_commit(session):

    changed = session.info.pop(
        INVALIDATION_FLAG,
        False,
    )

    if not changed:
        return

    invalidate_analytics_cache()


# ============================================================
# CLEAR FLAG IF TRANSACTION IS ROLLED BACK
# ============================================================

@event.listens_for(ORMSession, "after_rollback")
def clear_invalidation_after_rollback(session):

    session.info.pop(
        INVALIDATION_FLAG,
        None,
    )


# ============================================================
# DIRECT TEST
# ============================================================

if __name__ == "__main__":

    print("=" * 50)
    print("AEROINSPECT AI REDIS CACHE TEST")
    print("=" * 50)

    print(
        "Redis connected:",
        redis_health_check(),
    )

    print(
        "Cache lifetime:",
        CACHE_TTL,
        "seconds",
    )

    if redis_health_check():

        print(
            "Cache key:",
            get_cache_key(30),
        )
