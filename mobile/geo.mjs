const latitudeLimit = 85.0511287798066
const radians = Math.PI / 180
const mercatorY = degrees => Math.asinh(Math.tan(degrees * radians)) / radians
const latitude = y => Math.abs(y) >= 180
  ? Math.sign(y) * latitudeLimit
  : Math.atan(Math.sinh(y * radians)) / radians

function visible(rock) {
  return rock && (rock.visibility === 'exact' || rock.visibility === 'approximate') &&
    Number.isFinite(rock.lat) && Math.abs(rock.lat) <= latitudeLimit &&
    Number.isFinite(rock.lon) && Math.abs(rock.lon) <= 180
}

// Bounds are geographic degrees for one north-up Web Mercator raster.
// Reject ambiguous or unsupported extents rather than guessing a position.
export function projectPoint(rock, bounds) {
  if (!bounds || !visible(rock)) return null
  const { lat, lon } = rock
  const { west, east, south, north } = bounds
  if (![west, east, south, north].every(Number.isFinite)) return null
  if (west < -180 || east > 180 || west >= east ||
      south < -latitudeLimit || north > latitudeLimit || south >= north) return null
  if (lon < west || lon > east || lat < south || lat > north) return null

  const top = mercatorY(north)
  const height = top - mercatorY(south)
  if (height <= 0) return null
  return { u: (lon - west) / (east - west), v: (top - mercatorY(lat)) / height }
}

// Shift rather than shrink at a world edge. If the aspect would force a span
// larger than the world, retaining every point takes precedence.
function fitAxis(low, high, span) {
  if (span >= 360) return [-180, 180]
  const start = (low + high - span) / 2
  if (start <= -180) return [-180, -180 + span]
  if (start + span >= 180) return [180 - span, 180]
  return [start, start + span]
}

export function fitBounds(rocks, aspectRatio = 1) {
  let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity
  for (const rock of rocks ?? []) {
    if (!visible(rock)) continue
    const y = mercatorY(rock.lat)
    left = Math.min(left, rock.lon)
    right = Math.max(right, rock.lon)
    bottom = Math.min(bottom, y)
    top = Math.max(top, y)
  }
  if (left === Infinity) return null

  // Both axes are projected degrees. Leave the outer 10% free at each end
  // and give coincident points a finite frame, even before layout settles.
  const ratio = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1
  const width = Math.max((right - left) / .8, .0001)
  const height = Math.max((top - bottom) / .8, .0001)
  const [west, east] = fitAxis(left, right, Math.max(width, height * ratio))
  const [low, high] = fitAxis(bottom, top, Math.max(height, width / ratio))
  return { west, east, south: latitude(low), north: latitude(high) }
}
