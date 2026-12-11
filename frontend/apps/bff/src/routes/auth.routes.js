const express = require("express");
const authMock = require("../mocks/auth.mock");

// Demo-only login backed by mocks/auth.mock.js. index.js mounts this router only
// when USE_MOCK=true, and refuses to start with USE_MOCK=true in production.
const router = express.Router();

router.get("/roles", (_req, res) => {
  res.json({ data: authMock.roles });
});

router.post("/login", (req, res) => {
  const { role, phone, password, mfaCode } = req.body || {};

  const normalizeDigits = (value) =>
    typeof value === "string" ? value.replace(/\D+/g, "") : "";
  const normalizedPhone = normalizeDigits(phone);
  const normalizedMfa = normalizeDigits(mfaCode);
  const normalizedPassword = typeof password === "string" ? password.trim() : "";
  // Compare the last 9 digits so "+213 555 12 34 56" and "0555123456" match,
  // but never accept a partial number.
  const PHONE_DIGITS = 9;
  const phoneMatches = (accountPhone, inputPhone) =>
    accountPhone.length >= PHONE_DIGITS &&
    inputPhone.length >= PHONE_DIGITS &&
    accountPhone.slice(-PHONE_DIGITS) === inputPhone.slice(-PHONE_DIGITS);

  const account = authMock.accounts.find((item) =>
    phoneMatches(normalizeDigits(item.phone), normalizedPhone),
  );

  // The role always comes from the account. A role chosen on the login form
  // must match it; it can never grant a different one.
  const roleEntry = account && authMock.roles.find((item) => item.id === account.roleId);

  if (
    !account ||
    !roleEntry ||
    (role && role !== account.roleId) ||
    account.password !== normalizedPassword
  ) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  if (roleEntry.mfaRequired && account.mfaCode !== normalizedMfa) {
    return res.status(401).json({ error: "MFA code required" });
  }

  return res.json({
    data: {
      user: {
        id: account.id,
        name: account.name,
        role: roleEntry.id,
        label: roleEntry.label,
        phone: account.phone,
        mfaRequired: roleEntry.mfaRequired
      },
      token: `mock-token-${account.id}`
    }
  });
});

module.exports = router;
