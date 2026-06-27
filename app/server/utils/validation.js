import { httpError } from './httpError.js';

export function requireString(value, fieldName, { min = 1, max = 255 } = {}) {
  if (typeof value !== 'string') {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be a string.`);
  }

  const trimmed = value.trim();
  if (trimmed.length < min) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} is required.`);
  }
  if (trimmed.length > max) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be ${max} characters or fewer.`);
  }

  return trimmed;
}

export function requireEmail(value, fieldName) {
  const email = requireString(value, fieldName, { max: 255 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be a valid email address.`);
  }

  return email;
}

export function optionalString(value, fieldName, { max = 255 } = {}) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return requireString(value, fieldName, { min: 1, max });
}

export function requireInteger(value, fieldName) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^-?\d+$/.test(trimmed)) {
      const numeric = Number(trimmed);
      if (Number.isSafeInteger(numeric)) {
        return numeric;
      }
    }
  }

  throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be an integer.`);
}

export function requireEnum(value, fieldName, allowedValues) {
  if (!allowedValues.includes(value)) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be one of: ${allowedValues.join(', ')}.`);
  }
  return value;
}

export function requireIsoDate(value, fieldName) {
  const date = requireString(value, fieldName, { max: 10 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must use YYYY-MM-DD format.`);
  }

  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be a valid date.`);
  }

  return date;
}

export function requireTime(value, fieldName) {
  const time = requireString(value, fieldName, { max: 5 });
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must use HH:MM format.`);
  }

  return time;
}

export function requireRating(value, fieldName) {
  const rating = requireInteger(value, fieldName);
  if (rating < 1 || rating > 5) {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be between 1 and 5.`);
  }
  return rating;
}

export function requireBoolean(value, fieldName) {
  if (typeof value !== 'boolean') {
    throw httpError(400, 'VALIDATION_ERROR', `${fieldName} must be true or false.`);
  }
  return value;
}
