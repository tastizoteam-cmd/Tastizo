import { useState, useEffect, useCallback, useRef } from 'react'
import { zoneAPI } from '@food/api'
const debugLog = (...args) => {}
const debugWarn = (...args) => {}
const debugError = (...args) => {}

// ---- Cross-hook caching & in-flight de-dupe (module-level) ----
// Multiple screens/components call useZone(location). Without shared caching,
// we spam /food/zones/detect with the same coords.
const ZONE_CACHE_TTL_MS = 5 * 1000
const zoneCache = new Map() // key -> { ts, payload }
const zoneInFlight = new Map() // key -> Promise<payload>

if (typeof window !== 'undefined') {
  window.addEventListener('focus', () => {
    zoneCache.clear()
  })
}

const roundCoord = (v, digits = 5) => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  if (!Number.isFinite(n)) return null
  const p = 10 ** digits
  return Math.round(n * p) / p
}

const zoneKeyFromCoords = (lat, lng) => {
  const rLat = roundCoord(lat, 5)
  const rLng = roundCoord(lng, 5)
  if (rLat === null || rLng === null) return null
  return `${rLat},${rLng}`
}

const applyZonePayload = (data, { setZoneId, setZone, setZoneStatus }) => {
  if (data?.status === 'COMING_SOON' && data.zoneId) {
    setZoneId(data.zoneId)
    setZone(data.zone || null)
    setZoneStatus('COMING_SOON')
    localStorage.setItem('userZoneId', data.zoneId)
    localStorage.setItem('userZoneStatus', 'COMING_SOON')
    if (data.zone) {
      localStorage.setItem('userZone', JSON.stringify(data.zone))
    }
  } else if (data?.status === 'IN_SERVICE' && data.zoneId) {
    setZoneId(data.zoneId)
    setZone(data.zone || null)
    setZoneStatus('IN_SERVICE')
    localStorage.setItem('userZoneId', data.zoneId)
    localStorage.setItem('userZoneStatus', 'IN_SERVICE')
    localStorage.setItem('userZone', JSON.stringify(data.zone))
  } else {
    setZoneId(null)
    setZone(null)
    setZoneStatus('OUT_OF_SERVICE')
    localStorage.removeItem('userZoneId')
    localStorage.removeItem('userZoneStatus')
    localStorage.removeItem('userZone')
  }
}


function getInitialZoneSnapshot(location) {
  const key = zoneKeyFromCoords(location?.latitude, location?.longitude)
  if (key) {
    const cached = zoneCache.get(key)
    if (cached?.payload) {
      const payload = cached.payload
      if (payload.status === 'COMING_SOON' && payload.zoneId) {
        return { zoneId: payload.zoneId, zone: payload.zone || null, zoneStatus: 'COMING_SOON' }
      }
      if (payload.status === 'IN_SERVICE' && payload.zoneId) {
        return { zoneId: payload.zoneId, zone: payload.zone || null, zoneStatus: 'IN_SERVICE' }
      }
      return { zoneId: null, zone: null, zoneStatus: 'OUT_OF_SERVICE' }
    }
  }
  try {
    const cachedZoneId = localStorage.getItem('userZoneId')
    if (cachedZoneId) {
      const cachedZoneRaw = localStorage.getItem('userZone')
      const parsedZone = cachedZoneRaw ? JSON.parse(cachedZoneRaw) : null
      const cachedStatus = parsedZone?.isComingSoon
        ? 'COMING_SOON'
        : (localStorage.getItem('userZoneStatus') || 'IN_SERVICE')
      return { zoneId: cachedZoneId, zone: parsedZone, zoneStatus: cachedStatus }
    }
  } catch {
    // ignore
  }
  return { zoneId: null, zone: null, zoneStatus: 'loading' }
}

/**
 * Hook to detect and manage user's zone based on location
 * Automatically detects zone when location is available
 */
export function useZone(location) {
  const initialSnapshotRef = useRef(null)
  if (!initialSnapshotRef.current) {
    initialSnapshotRef.current = getInitialZoneSnapshot(location)
  }
  const [zoneId, setZoneId] = useState(() => initialSnapshotRef.current.zoneId)
  const [zoneStatus, setZoneStatus] = useState(() => initialSnapshotRef.current.zoneStatus) // 'loading' | 'IN_SERVICE' | 'OUT_OF_SERVICE' | 'COMING_SOON'
  const [zone, setZone] = useState(() => initialSnapshotRef.current.zone)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const prevCoordsRef = useRef({ latitude: null, longitude: null })
  const debounceTimerRef = useRef(null)

  // Detect zone when location is available
  const detectZone = useCallback(async (lat, lng) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setZoneStatus("OUT_OF_SERVICE");
      setZoneId(null);
      setZone(null);
      return;
    }

    try {
      setLoading(true)
      setError(null)

      const key = zoneKeyFromCoords(lat, lng)
      const now = Date.now()
      if (key) {
        const cached = zoneCache.get(key)
        if (cached && now - cached.ts < ZONE_CACHE_TTL_MS) {
          applyZonePayload(cached.payload, { setZoneId, setZone, setZoneStatus })
          return
        }
      }

      const promise = (() => {
        if (key && zoneInFlight.has(key)) return zoneInFlight.get(key)
        const p = zoneAPI
          .detectZone(lat, lng)
          .then((response) => {
            if (!response?.data?.success) {
              throw new Error(response?.data?.message || 'Failed to detect zone')
            }
            return response.data.data
          })
          .finally(() => {
            if (key) zoneInFlight.delete(key)
          })
        if (key) zoneInFlight.set(key, p)
        return p
      })()

      const data = await promise
      if (key) zoneCache.set(key, { ts: now, payload: data })
      applyZonePayload(data, { setZoneId, setZone, setZoneStatus })
    } catch (err) {
      debugError("Error detecting zone:", err);
      setError(
        err.response?.data?.message || err.message || "Failed to detect zone",
      );

      // Try to use cached zone if available
      const cachedZoneId = localStorage.getItem("userZoneId");
      if (cachedZoneId) {
        const cachedZoneRaw = localStorage.getItem("userZone");
        const parsedZone = cachedZoneRaw ? JSON.parse(cachedZoneRaw) : null;
        const cachedStatus = parsedZone?.isComingSoon
          ? "COMING_SOON"
          : (localStorage.getItem("userZoneStatus") || "IN_SERVICE");
        setZoneId(cachedZoneId);
        setZone(parsedZone);
        setZoneStatus(cachedStatus);
      } else {
        // Network/CORS/backend failures should not be treated as confirmed out-of-zone.
        setZoneStatus("loading");
        setZoneId(null);
        setZone(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-detect zone when location changes
  useEffect(() => {
    const lat = roundCoord(location?.latitude, 6)
    const lng = roundCoord(location?.longitude, 6)

    // Check if coordinates have changed significantly (threshold: ~10 meters)
    const coordThreshold = 0.0001; // approximately 10 meters
    const coordsChanged =
      !prevCoordsRef.current.latitude ||
      !prevCoordsRef.current.longitude ||
      Math.abs(prevCoordsRef.current.latitude - (lat || 0)) > coordThreshold ||
      Math.abs(prevCoordsRef.current.longitude - (lng || 0)) > coordThreshold;

    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      // Only detect zone if coordinates changed significantly
      if (coordsChanged) {
        prevCoordsRef.current = { latitude: lat, longitude: lng }
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current)
        }
        debounceTimerRef.current = setTimeout(() => {
          detectZone(lat, lng)
        }, 350)
      }
    } else {
      // Try to use cached zone if location not available
      const cachedZoneId = localStorage.getItem("userZoneId");
      if (cachedZoneId) {
        const cachedZoneRaw = localStorage.getItem("userZone");
        const parsedZone = cachedZoneRaw ? JSON.parse(cachedZoneRaw) : null;
        const cachedStatus = parsedZone?.isComingSoon
          ? "COMING_SOON"
          : (localStorage.getItem("userZoneStatus") || "IN_SERVICE");
        setZoneId(cachedZoneId);
        setZone(parsedZone);
        setZoneStatus(cachedStatus);
      } else {
        setZoneStatus("OUT_OF_SERVICE");
        setZoneId(null);
        setZone(null);
      }
    }
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }
    }
  }, [location?.latitude, location?.longitude, detectZone])

  // Re-detect zone when tab regains focus or storage changes
  useEffect(() => {
    const handleRevalidate = () => {
      zoneCache.clear()
      const lat = roundCoord(location?.latitude, 6)
      const lng = roundCoord(location?.longitude, 6)
      if (lat !== null && lng !== null) {
        detectZone(lat, lng)
      }
    }
    window.addEventListener('focus', handleRevalidate)
    window.addEventListener('storage', handleRevalidate)
    return () => {
      window.removeEventListener('focus', handleRevalidate)
      window.removeEventListener('storage', handleRevalidate)
    }
  }, [location?.latitude, location?.longitude, detectZone])

  // Manual refresh zone
  const refreshZone = useCallback(() => {
    const lat = location?.latitude;
    const lng = location?.longitude;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      detectZone(lat, lng);
    }
  }, [location?.latitude, location?.longitude, detectZone]);

  return {
    zoneId,
    zone,
    zoneStatus,
    loading,
    error,
    isInService: zoneStatus === "IN_SERVICE",
    isComingSoon: zoneStatus === "COMING_SOON",
    isOutOfService: zoneStatus === "OUT_OF_SERVICE" || zoneStatus === "COMING_SOON",
    refreshZone,
  };
}
