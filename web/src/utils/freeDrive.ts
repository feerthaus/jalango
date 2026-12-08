/** Above this speed (m/s, ~15 km/h) the GPS heading is steady enough to turn the map by. */
export const FREE_DRIVE_TURN_SPEED = 4;

/**
 * Driving without a route: the map turns with the car so it always points up
 * the screen, like during navigation (drivers said the car looked "sideways"
 * on a north-up map). Returns the map bearing to use, or null to leave the
 * map as it is (stopped, crawling, or no heading: GPS heading is noise then).
 */
export function freeDriveBearing(speed: number | null | undefined, heading: number | null | undefined): number | null {
  if (speed == null || heading == null || !Number.isFinite(heading)) return null;
  return speed >= FREE_DRIVE_TURN_SPEED ? ((heading % 360) + 360) % 360 : null;
}
