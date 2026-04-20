/**
 * validators.js — Input Validation for Nudge Payloads
 * ─────────────────────────────────────────────────────
 * Centralised validation keeps index.js clean — same pattern
 * as a Java Bean Validation or Express middleware chain.
 */

'use strict';

/** @typedef {'tactical'|'momentum'|'prediction'|'wicket'|'stat'} NudgeType */
const VALID_TYPES = new Set(['tactical', 'momentum', 'prediction', 'wicket', 'stat']);

/** Maximum nudge text length — prevents runaway payloads */
const MAX_TEXT_LENGTH = 500;

/**
 * Validates an incoming nudge payload.
 *
 * TypeScript signature (for reference):
 *   interface NudgePayload {
 *     matchId:   string;   // e.g. "match_ipl_2025_gt_lsg"
 *     nudgeText: string;   // AI-generated insight text
 *     nudgeType: NudgeType;
 *     icon?:     string;   // Emoji prefix, optional
 *     confidence?: number; // 0–100, optional
 *   }
 *
 * @param {Record<string,any>} data
 * @returns {{ valid: boolean, errors: string[] }}
 */
function validateNudgePayload(data) {
  const errors = [];

  if (!data)                         { return { valid: false, errors: ['Request body is empty'] }; }
  if (typeof data.matchId !== 'string' || !data.matchId.trim())
                                     { errors.push('"matchId" is required and must be a non-empty string'); }
  if (typeof data.nudgeText !== 'string' || !data.nudgeText.trim())
                                     { errors.push('"nudgeText" is required and must be a non-empty string'); }
  if (data.nudgeText && data.nudgeText.length > MAX_TEXT_LENGTH)
                                     { errors.push(`"nudgeText" must not exceed ${MAX_TEXT_LENGTH} characters`); }
  if (!VALID_TYPES.has(data.nudgeType))
                                     { errors.push(`"nudgeType" must be one of: ${[...VALID_TYPES].join(', ')}`); }
  if (data.confidence !== undefined && (typeof data.confidence !== 'number' || data.confidence < 0 || data.confidence > 100))
                                     { errors.push('"confidence" must be a number between 0 and 100'); }

  return { valid: errors.length === 0, errors };
}

/**
 * Maps nudgeType to display category + default icon.
 * Mirrors the frontend tag system (TACTICAL, MOMENTUM, etc.)
 */
function resolveNudgeMeta(nudgeType) {
  const META = {
    tactical:   { category: 'TACTICAL',   icon: '💡' },
    momentum:   { category: 'MOMENTUM',   icon: '🚨' },
    prediction: { category: 'PREDICTION', icon: '🔮' },
    wicket:     { category: 'WICKET',     icon: '🎯' },
    stat:       { category: 'STAT',       icon: '📊' },
  };
  return META[nudgeType] || { category: 'STAT', icon: '📊' };
}

module.exports = { validateNudgePayload, resolveNudgeMeta };
