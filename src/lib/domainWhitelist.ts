export interface DomainCheckResult {
  allowed: boolean;
  message?: string;
}

const COMPANY_DOMAIN = "quichub.com";

/**
 * QuicHub HR is internal. An address is allowed only when it is exactly
 * name@quichub.com. This does not consult a setting that could be turned off.
 */
export async function checkEmailDomainAllowed(email: string): Promise<DomainCheckResult> {
  const domain = email.trim().toLowerCase().split("@")[1];
  const local = email.trim().split("@")[0];
  if (domain === COMPANY_DOMAIN && local.trim().length > 0 && email.split("@").length === 2) {
    return { allowed: true };
  }
  return {
    allowed: false,
    message: "Only @quichub.com email addresses can be used.",
  };
}
