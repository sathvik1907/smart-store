import helmet from "helmet";
import { rateLimit } from "express-rate-limit";

// Set RATE_LIMIT_DISABLED=1 to switch every limiter off (needed for the traffic simulator).
const disabled = () => process.env.RATE_LIMIT_DISABLED === "1";

export function makeLimiter({ windowMs, limit, message = "Too many requests, please slow down.", ...rest }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: disabled,
    message: { message },
    ...rest,
  });
}

// images are loaded by the browser through the dev proxy, but allow cross-origin use for deployments
export const securityHeaders = helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } });
