import { ROLES } from '../config/roles.js';
import { forbidden } from '../utils/http.js';

/**
 * Returns a Mongo filter restricting records to the user's authorised area.
 * Records must carry `lga` and `ward` fields (or the names passed in).
 */
export function scopeFilter(user, { lgaField = 'lga', wardField = 'ward' } = {}) {
  if (user.role === ROLES.LGA_COORDINATOR) {
    if (!user.assignedLga) throw forbidden('No LGA has been assigned to your account');
    return { [lgaField]: user.assignedLga };
  }
  if (user.role === ROLES.WARD_COORDINATOR) {
    if (!user.assignedWard) throw forbidden('No ward has been assigned to your account');
    return { [wardField]: user.assignedWard };
  }
  return {};
}

/** Throws if the record (with lga/ward ids) is outside the user's authorised area. */
export function assertInScope(user, record) {
  const lga = String(record.lga?._id || record.lga || '');
  const ward = String(record.ward?._id || record.ward || '');
  if (user.role === ROLES.LGA_COORDINATOR && String(user.assignedLga) !== lga) {
    throw forbidden('This record is outside your assigned LGA');
  }
  if (user.role === ROLES.WARD_COORDINATOR && String(user.assignedWard) !== ward) {
    throw forbidden('This record is outside your assigned ward');
  }
}
