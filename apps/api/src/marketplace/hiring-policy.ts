import type {
  CustomerVerificationStatus,
  HiringEligibility,
} from "../auth/types.js"

export const HIRER_FREE_JOB_LIMIT = 10

export function getHiringEligibility(
  jobsPosted: number,

  verificationStatus: CustomerVerificationStatus,
): HiringEligibility {
  const verificationRequired =
    jobsPosted >= HIRER_FREE_JOB_LIMIT && verificationStatus !== "verified"

  return {
    jobsPosted,

    freePostingLimit: HIRER_FREE_JOB_LIMIT,

    remainingFreePosts: Math.max(0, HIRER_FREE_JOB_LIMIT - jobsPosted),

    verificationStatus,

    verificationRequired,

    canPostJob: !verificationRequired,
  }
}
