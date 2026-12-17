import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";
import { makeLimiter } from "../security.js";

const router = Router();
const sign = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });

// login: only FAILED attempts count, so normal users are not affected
const loginLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: true,
  message: "Too many failed logins. Try again in 15 minutes.",
});
// register: only SUCCESSFUL sign-ups count
const registerLimiter = makeLimiter({
  windowMs: 60 * 60 * 1000, limit: 20, skipFailedRequests: true,
  message: "Too many sign-ups from this address. Try again later.",
});

const isStr = (v, max) => typeof v === "string" && v.length > 0 && v.length <= max;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post("/register", registerLimiter, async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (!isStr(name, 100) || !isStr(email, 254) || !isStr(password, 72) || password.length < 6)
      return res.status(400).json({ message: "Name, email and a password of 6 to 72 characters are required" });
    const mail = email.trim().toLowerCase();
    if (!EMAIL.test(mail)) return res.status(400).json({ message: "Invalid email address" });
    if (await User.findOne({ email: mail })) return res.status(409).json({ message: "Email already registered" });
    const user = await User.create({ name: name.trim(), email: mail, password: await bcrypt.hash(password, 10) });
    res.status(201).json({ token: sign(user._id), user: { id: user._id, name: user.name, email: mail, role: user.role } });
  } catch (e) { next(e); }
});

router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!isStr(email, 254) || !isStr(password, 72))
      return res.status(400).json({ message: "Email and password are required" });
    const mail = email.trim().toLowerCase();
    const user = await User.findOne({ email: mail }).select("+password");
    if (!user || !(await bcrypt.compare(password, user.password)))
      return res.status(401).json({ message: "Invalid credentials" });
    res.json({ token: sign(user._id), user: { id: user._id, name: user.name, email: mail, role: user.role } });
  } catch (e) { next(e); }
});

router.get("/me", protect, (req, res) => res.json({ user: req.user }));

export default router;
