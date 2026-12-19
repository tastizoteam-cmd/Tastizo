import { locationAPI, zoneAPI } from "@food/api";

const GEOMETRY_PRECISION_RANK = {
  ROOFTOP: 4,
  RANGE_INTERPOLATED: 3,
  GEOMETRIC_CENTER: 2,
  APPROXIMATE: 1,
};

const pickBestGoogleGeocodeResult = (results = []) => {
  if (!Array.isArray(results) || results.length === 0) return null;
  return [...results].sort((a, b) => {
    const rankA = GEOMETRY_PRECISION_RANK[a?.geometry?.location_type] || 0;
    const rankB = GEOMETRY_PRECISION_RANK[b?.geometry?.location_type] || 0;
    return rankB - rankA;
  })[0];
};

const parseGoogleGeocodeResult = (result) => {
  if (!result) return null;
  const components = Array.isArray(result.address_components)
    ? result.address_components
    : [];

  const getComponent = (types) => {
    const match = components.find((c) =>
      types.some((t) => c.types?.includes(t))
    );
    return match?.long_name || "";
  };

  const streetNumber = getComponent(["street_number"]);
  const route = getComponent(["route"]);
  const premise = getComponent(["premise", "subpremise"]);
  const pointOfInterest = getComponent([
    "point_of_interest",
    "establishment",
    "landmark",
  ]);
  const area = getComponent([
    "sublocality_level_1",
    "sublocality_level_2",
    "sublocality",
    "neighborhood",
  ]);
  const city = getComponent([
    "locality",
    "administrative_area_level_2",
    "administrative_area_level_3",
  ]);
  const state = getComponent(["administrative_area_level_1"]);
  const pincode = getComponent(["postal_code"]);

  const formattedAddress = String(result.formatted_address || "")
    .replace(/,\s*India\s*$/i, "")
    .trim();
  const streetLine = [streetNumber, route].filter(Boolean).join(" ").trim();
  const addressLine1 =
    [premise, streetLine].filter(Boolean).join(", ").trim() ||
    streetLine ||
    area ||
    formattedAddress.split(",")[0]?.trim() ||
    "";

  return {
    formattedAddress,
    addressLine1,
    addressLine2: area && addressLine1 !== area ? area : "",
    area: area || city,
    city,
    state,
    pincode,
    landmark: pointOfInterest || premise || "",
  };
};

/**
 * Captures a high-accuracy GPS fix using getCurrentPosition + watchPosition refinement.
 * Resolves early once accuracy <= targetAccuracy (default 25m) or after watchWindowMs.
 */
export const getPreciseGpsCoordinates = (options = {}) =>
  new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Geolocation is not supported by this browser"));
      return;
    }

    const targetAccuracy = Number(options.targetAccuracy) || 25;
    const watchWindowMs = Number(options.watchWindowMs) || 8000;
    const maxWaitMs = Number(options.maxWaitMs) || 20000;
    const geoOptions = {
      enableHighAccuracy: true,
      timeout: maxWaitMs,
      maximumAge: 0,
    };

    let settled = false;
    let bestPosition = null;
    let watchId = null;
    let windowTimer = null;
    let hardTimer = null;

    const cleanup = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (windowTimer) {
        clearTimeout(windowTimer);
        windowTimer = null;
      }
      if (hardTimer) {
        clearTimeout(hardTimer);
        hardTimer = null;
      }
    };

    const finishWithPosition = (pos) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(pos);
    };

    const finishWithError = (err) => {
      if (settled) return;
      if (bestPosition) {
        finishWithPosition(bestPosition);
        return;
      }
      settled = true;
      cleanup();
      reject(err);
    };

    const considerPosition = (pos) => {
      if (!pos?.coords) return;
      const acc = Number(pos.coords.accuracy);
      const bestAcc = Number(bestPosition?.coords?.accuracy ?? Infinity);
      if (!bestPosition || (Number.isFinite(acc) && acc < bestAcc)) {
        bestPosition = pos;
      }
      if (Number.isFinite(acc) && acc <= targetAccuracy) {
        finishWithPosition(bestPosition);
      }
    };

    hardTimer = setTimeout(() => {
      if (bestPosition) {
        finishWithPosition(bestPosition);
      } else {
        finishWithError(
          new Error("Location request timed out. Please enable GPS and try again.")
        );
      }
    }, maxWaitMs);

    windowTimer = setTimeout(() => {
      if (bestPosition) {
        finishWithPosition(bestPosition);
      }
    }, watchWindowMs);

    navigator.geolocation.getCurrentPosition(
      considerPosition,
      (err) => {
        if (err?.code === 1) {
          finishWithError(err);
        }
      },
      geoOptions
    );

    watchId = navigator.geolocation.watchPosition(
      considerPosition,
      (err) => {
        if (err?.code === 1) {
          finishWithError(err);
        }
      },
      geoOptions
    );
  });

const reverseGeocodeCoords = async (latitude, longitude) => {
  // Primary: Google Maps Geocoder if loaded on window
  if (typeof window !== "undefined" && window.google?.maps?.Geocoder) {
    try {
      const parsed = await new Promise((resolve, reject) => {
        const geocoder = new window.google.maps.Geocoder();
        geocoder.geocode(
          { location: { lat: latitude, lng: longitude }, region: "in" },
          (results, status) => {
            if (status === "OK" && results?.length) {
              resolve(
                parseGoogleGeocodeResult(pickBestGoogleGeocodeResult(results))
              );
            } else {
              reject(new Error(`Google geocoder failed: ${status}`));
            }
          }
        );
      });
      if (parsed?.formattedAddress || parsed?.city || parsed?.area) {
        return parsed;
      }
    } catch {
      // Fall through to backend reverse geocode
    }
  }

  // Fallback: Backend reverseGeocode API
  try {
    const response = await locationAPI.reverseGeocode(latitude, longitude, {
      force: true,
    });
    const raw = response?.data?.data;
    const result = Array.isArray(raw?.results) ? raw.results[0] : raw;
    const addr = result?.address_components || {};

    const formattedAddress = String(result?.formatted_address || "")
      .replace(/,\s*India\s*$/i, "")
      .trim();
    const houseNumber = addr.house_number || "";
    const road =
      addr.road || addr.pedestrian || addr.footway || addr.path || "";
    const building = addr.building || addr.amenity || "";
    const area =
      addr.neighbourhood ||
      addr.suburb ||
      addr.residential ||
      addr.quarter ||
      addr.city_district ||
      "";
    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      addr.county ||
      "";
    const state = addr.state || "";
    const pincode = addr.postcode || "";

    const streetLine = [houseNumber, road].filter(Boolean).join(" ").trim();
    const addressLine1 =
      [building, streetLine].filter(Boolean).join(", ").trim() ||
      streetLine ||
      area ||
      formattedAddress.split(",")[0]?.trim() ||
      "";

    return {
      formattedAddress,
      addressLine1,
      addressLine2: area && addressLine1 !== area ? area : "",
      area: area || city,
      city,
      state,
      pincode,
      landmark: building || "",
    };
  } catch {
    return {
      formattedAddress: "",
      addressLine1: "",
      addressLine2: "",
      area: "",
      city: "",
      state: "",
      pincode: "",
      landmark: "",
    };
  }
};

/**
 * Fetches exact current GPS coordinates, reverse-geocodes address fields,
 * and detects matching service zoneId.
 */
export const fetchExactGpsLocation = async (options = {}) => {
  const pos = await getPreciseGpsCoordinates(options);
  const latitude = Number(pos.coords.latitude.toFixed(6));
  const longitude = Number(pos.coords.longitude.toFixed(6));
  const accuracy = Number.isFinite(pos.coords.accuracy)
    ? Math.round(pos.coords.accuracy)
    : null;

  const [geo, zoneId] = await Promise.all([
    reverseGeocodeCoords(latitude, longitude),
    zoneAPI
      .detectZone(latitude, longitude)
      .then((res) => {
        const z = res?.data?.data?.zone || res?.data?.data;
        return z?._id ? String(z._id) : "";
      })
      .catch(() => ""),
  ]);

  return {
    latitude,
    longitude,
    accuracy,
    formattedAddress:
      geo.formattedAddress ||
      [geo.addressLine1, geo.area, geo.city, geo.state, geo.pincode]
        .filter(Boolean)
        .join(", "),
    addressLine1: geo.addressLine1 || "",
    addressLine2: geo.addressLine2 || "",
    area: geo.area || "",
    city: geo.city || "",
    state: geo.state || "",
    pincode: geo.pincode || "",
    landmark: geo.landmark || "",
    zoneId,
  };
};
