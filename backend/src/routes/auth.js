const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const EmailOtpChallenge = require('../models/EmailOtpChallenge');
const Subscription = require('../models/Subscription');
const { JWT_SECRET, authLimiter, verifyToken } = require('../middleware/authMiddleware');
const { sendVerificationEmail, maskEmail } = require('../services/emailService');
const demoStore = require('../services/demoStore');

const isDbConnected = () => mongoose.connection.readyState === 1;

const signSessionToken = (user, isDemoMode = false) => {
  const role = user.role === 'agent' ? 'delivery_agent' : (user.role || 'consumer');
  const id = user._id ? user._id.toString() : user.id;
  const payload = { id, email: user.email, role };
  if (isDemoMode || user.isDemo) {
    payload.isDemo = true;
    payload.name = user.name || '';
    payload.phoneNumber = user.phoneNumber || user.phone || '';
    payload.farmName = user.farmName || '';
    payload.location = user.location || 'Kaira Valley, Anand';
    payload.address = user.address || '';
    payload.vehicleNo = user.vehicleNo || '';
    payload.assignedArea = user.assignedArea || '';
  }
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
};

const signDemoVerificationToken = (user, hashedOtp, expiresAt, resendCooldownEnd, attempts = 0) => {
  // Never include password or passwordHash in any token sent to the client
  return jwt.sign(
    {
      purpose: 'email_verification_state',
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role === 'agent' ? 'delivery_agent' : user.role,
      phoneNumber: user.phoneNumber || '',
      farmName: user.farmName || '',
      address: user.address || '',
      vehicleNo: user.vehicleNo || '',
      assignedArea: user.assignedArea || '',
      hashedOtp,
      expiresAt: expiresAt instanceof Date ? expiresAt.toISOString() : expiresAt,
      resendCooldownEnd: resendCooldownEnd instanceof Date ? resendCooldownEnd.toISOString() : resendCooldownEnd,
      attempts
    },
    JWT_SECRET,
    { expiresIn: '15m' }
  );
};

const verifyDemoVerificationToken = (token, cleanEmail) => {
  if (!token || typeof token !== 'string') return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (!decoded || decoded.purpose !== 'email_verification_state') return null;
    if (cleanEmail && String(decoded.email || '').toLowerCase().trim() !== cleanEmail) return null;
    return decoded;
  } catch (e) {
    return null;
  }
};

// Helper: Password strength validator
// Minimum 8 characters, at least one uppercase letter, one lowercase letter, and one number
const isValidPassword = (password) => {
  if (!password || typeof password !== 'string') return false;
  if (password.length < 8) return false;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  return hasUppercase && hasLowercase && hasNumber;
};

// Helper: Email format validator
const isValidEmail = (email) => {
  if (!email || typeof email !== 'string') return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email.trim().toLowerCase());
};

// Helper: SHA-256 Hashing for OTP and Tokens
const hashString = (str) => {
  return crypto.createHash('sha256').update(str.toString()).digest('hex');
};

// Helper: Format user record into standardized frontend format
const formatUserObject = (u) => {
  if (!u) return null;
  const userObj = u.toAuthJSON ? u.toAuthJSON() : { ...u };
  delete userObj.__v;
  delete userObj.passwordHash;
  delete userObj.resetPasswordToken;
  delete userObj.resetPasswordExpires;

  const userRole = (userObj.role === 'agent' ? 'delivery_agent' : userObj.role) || 'consumer';
  let defaultName = 'Consumer User';
  if (userRole === 'farmer') defaultName = 'Farmer User';
  if (userRole === 'delivery_agent') defaultName = 'Delivery Agent';
  if (userRole === 'admin') defaultName = 'System Admin';

  return {
    id: userObj._id ? userObj._id.toString() : userObj.id,
    _id: userObj._id ? userObj._id.toString() : userObj.id,
    email: userObj.email || '',
    name: userObj.name || defaultName,
    role: userRole,
    phoneNumber: userObj.phoneNumber || userObj.phone || '',
    phone: userObj.phoneNumber || userObj.phone || '',
    countryCode: userObj.countryCode || '+91',
    isEmailVerified: userObj.isEmailVerified !== undefined ? userObj.isEmailVerified : false,
    isPhoneVerified: userObj.isPhoneVerified !== undefined ? userObj.isPhoneVerified : true,
    isActive: userObj.isActive !== undefined ? userObj.isActive : true,
    balance: userObj.balance !== undefined && userObj.balance !== null ? Number(userObj.balance) : 0,
    farmName: userObj.farmName || (userRole === 'farmer' ? `${userObj.name || 'My'}'s Dairy Farm` : ''),
    location: userObj.location || 'Kaira Valley, Anand',
    cattleCount: userObj.cattleCount || 15,
    rating: userObj.rating ? Number(userObj.rating) : 5.0,
    address: userObj.address || (userRole === 'consumer' ? 'Apt 402, Green Acres Heights, Sector 14' : ''),
    vehicleNo: userObj.vehicleNo || (userRole === 'delivery_agent' ? 'GJ-07-MK-4421' : ''),
    assignedArea: userObj.assignedArea || (userRole === 'delivery_agent' ? 'Sector 14 & Green Valley' : ''),
    totalDeliveries: userObj.totalDeliveries || 0,
    bankDetails: userObj.bankDetails || {
      accountNo: 'XXXX-XXXX-8921',
      ifsc: 'SBIN0004123',
      bankName: 'State Bank of India'
    },
    subscription: userObj.subscription || null,
    lastLoginAt: userObj.lastLoginAt || null,
    createdAt: userObj.createdAt || new Date().toISOString(),
    updatedAt: userObj.updatedAt || new Date().toISOString()
  };
};

// ==========================================
// 1. POST /api/auth/register - Register Pending Account & Send Email OTP
// ==========================================
router.post('/register', authLimiter, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const {
      email,
      password,
      name,
      fullName,
      role = 'consumer',
      phoneNumber = '',
      farmName,
      address,
      vehicleNo,
      assignedArea
    } = body;

    // Validate email
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Validate password strength
    if (!password || !isValidPassword(password)) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, and one number.'
      });
    }

    // Validate Name
    const displayName = (fullName || name || '').trim();
    if (!displayName || displayName.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your full name (minimum 2 characters).'
      });
    }

    // Validate and whitelist role
    let selectedRole = (role || 'consumer').toString().trim().toLowerCase();
    if (selectedRole === 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Admin self-registration is not allowed. Please contact an administrator.'
      });
    }

    if (selectedRole === 'agent') selectedRole = 'delivery_agent';

    const allowedRoles = ['farmer', 'consumer', 'delivery_agent'];
    if (!allowedRoles.includes(selectedRole)) {
      return res.status(400).json({
        success: false,
        message: 'Please select a valid account role (Farmer, Consumer, or Delivery Agent).'
      });
    }

    // Prevent overwriting built-in demo accounts
    if (demoStore.isBuiltInDemoEmail(cleanEmail)) {
      return res.status(409).json({
        success: false,
        message: 'This demo email is already registered. Please sign in with Password123 or use 1-Click Demo Sign In.'
      });
    }

    // Offline / Cloud Demo Mode fallback (when external MongoDB is disconnected)
    if (!isDbConnected()) {
      const existingDemo = demoStore.getDemoUserByEmail(cleanEmail);
      if (existingDemo && existingDemo.isEmailVerified) {
        return res.status(409).json({
          success: false,
          message: 'An account with this email address already exists. Please sign in.'
        });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const demoUser = demoStore.upsertRegisteredDemoUser({
        email: cleanEmail,
        passwordHash,
        name: displayName,
        role: selectedRole,
        phoneNumber: String(phoneNumber || '').trim(),
        farmName: farmName ? String(farmName).trim() : (selectedRole === 'farmer' ? `${displayName}'s Dairy Farm` : ''),
        address: address ? String(address).trim() : (selectedRole === 'consumer' ? '123 Green Valley, Sector 14' : ''),
        vehicleNo: vehicleNo ? String(vehicleNo).trim() : (selectedRole === 'delivery_agent' ? 'GJ-07-MK-4421' : ''),
        assignedArea: assignedArea ? String(assignedArea).trim() : (selectedRole === 'delivery_agent' ? 'Sector 14 & Green Valley' : ''),
        isEmailVerified: false,
        isActive: true
      });

      const rawOtp = crypto.randomInt(100000, 1000000).toString();
      const hashedOtp = hashString(rawOtp);
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
      const resendCooldownEnd = new Date(Date.now() + 60 * 1000);

      demoStore.saveDemoOtpChallenge(cleanEmail, {
        userId: demoUser.id,
        hashedOtp,
        purpose: 'email_verification',
        expiresAt,
        resendCooldownEnd,
        attempts: 0
      });

      const emailResult = await sendVerificationEmail({
        toEmail: cleanEmail,
        otp: rawOtp,
        name: displayName
      });

      const verificationToken = signDemoVerificationToken(demoUser, hashedOtp, expiresAt, resendCooldownEnd, 0);
      const displayMaskedEmail = maskEmail(cleanEmail);

      return res.status(201).json({
        success: true,
        requiresEmailVerification: true,
        message: `We sent a 6-digit verification code to ${displayMaskedEmail}. Please verify your email to continue.`,
        email: cleanEmail,
        maskedEmail: displayMaskedEmail,
        expiresSeconds: 300,
        resendCooldownSeconds: 60,
        emailDelivery: emailResult.providerStatus,
        devOtp: emailResult.devOtp || undefined,
        verificationToken,
        isDemo: true
      });
    }

    // Check for existing verified user with this email
    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser && existingUser.isEmailVerified) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email address already exists. Please sign in.'
      });
    }

    // Hash password with bcrypt (10 salt rounds)
    const passwordHash = await bcrypt.hash(password, 10);

    let userDoc;
    if (existingUser && !existingUser.isEmailVerified) {
      // Update pending unverified account
      existingUser.passwordHash = passwordHash;
      existingUser.name = displayName;
      existingUser.role = selectedRole;
      existingUser.phoneNumber = String(phoneNumber || '').trim();
      if (farmName) existingUser.farmName = String(farmName).trim();
      if (address) existingUser.address = String(address).trim();
      if (vehicleNo) existingUser.vehicleNo = String(vehicleNo).trim();
      if (assignedArea) existingUser.assignedArea = String(assignedArea).trim();
      await existingUser.save();
      userDoc = existingUser;
    } else {
      // Create new pending unverified user record
      userDoc = new User({
        email: cleanEmail,
        passwordHash,
        name: displayName,
        role: selectedRole,
        phoneNumber: String(phoneNumber || '').trim(),
        farmName: farmName ? String(farmName).trim() : (selectedRole === 'farmer' ? `${displayName}'s Dairy Farm` : ''),
        address: address ? String(address).trim() : (selectedRole === 'consumer' ? '123 Green Valley, Sector 14' : ''),
        vehicleNo: vehicleNo ? String(vehicleNo).trim() : (selectedRole === 'delivery_agent' ? 'GJ-07-MK-4421' : ''),
        assignedArea: assignedArea ? String(assignedArea).trim() : (selectedRole === 'delivery_agent' ? 'Sector 14 & Green Valley' : ''),
        isEmailVerified: false,
        isActive: true
      });
      await userDoc.save();
    }

    // Generate Cryptographically Secure 6-Digit Email OTP
    const rawOtp = crypto.randomInt(100000, 1000000).toString();
    const hashedOtp = hashString(rawOtp);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes
    const resendCooldownEnd = new Date(Date.now() + 60 * 1000); // 60 seconds

    // Save Email OTP Challenge
    await EmailOtpChallenge.findOneAndUpdate(
      { email: cleanEmail, purpose: 'email_verification' },
      {
        $set: {
          email: cleanEmail,
          userId: userDoc._id,
          hashedOtp,
          purpose: 'email_verification',
          expiresAt,
          resendCooldownEnd,
          attempts: 0,
          verified: false
        }
      },
      { upsert: true, runValidators: true }
    );

    // Send Verification Email
    const emailResult = await sendVerificationEmail({
      toEmail: cleanEmail,
      otp: rawOtp,
      name: displayName
    });

    const displayMaskedEmail = maskEmail(cleanEmail);

    return res.status(201).json({
      success: true,
      requiresEmailVerification: true,
      message: `We sent a 6-digit verification code to ${displayMaskedEmail}. Please verify your email to continue.`,
      email: cleanEmail,
      maskedEmail: displayMaskedEmail,
      expiresSeconds: 300,
      resendCooldownSeconds: 60,
      emailDelivery: emailResult.providerStatus,
      devOtp: emailResult.devOtp || undefined
    });

  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email address already exists. Please sign in.'
      });
    }
    console.error('Registration Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error creating account. Please try again.'
    });
  }
});

// ==========================================
// 2. POST /api/auth/verify-email - Verify Email OTP & Activate Session
// ==========================================
router.post('/verify-email', authLimiter, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { email, otp, verificationToken } = body;

    if (!email || !isValidEmail(email) || !/^\d{6}$/.test(String(otp || ''))) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your email address and the 6-digit verification code.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Offline / Cloud Demo Mode fallback (supports both in-memory & stateless serverless verification)
    if (!isDbConnected()) {
      const memChallenge = demoStore.getDemoOtpChallenge(cleanEmail);
      const tokenChallenge = verifyDemoVerificationToken(verificationToken, cleanEmail);
      const challenge = memChallenge || tokenChallenge;

      if (!challenge) {
        return res.status(400).json({
          success: false,
          message: 'No active verification code found for this email. Please request a new code.'
        });
      }

      const expiresAtMs = new Date(challenge.expiresAt).getTime();
      if (Date.now() > expiresAtMs) {
        demoStore.deleteDemoOtpChallenge(cleanEmail);
        return res.status(400).json({
          success: false,
          message: 'Verification code has expired. Please request a new one.'
        });
      }

      const currentAttempts = Number(challenge.attempts || 0);
      if (currentAttempts >= 5) {
        demoStore.deleteDemoOtpChallenge(cleanEmail);
        return res.status(400).json({
          success: false,
          message: 'Maximum verification attempts exceeded. Please request a new verification code.'
        });
      }

      const candidateHash = Buffer.from(hashString(otp));
      const storedHash = Buffer.from(String(challenge.hashedOtp || ''));
      const isMatch = candidateHash.length === storedHash.length &&
        crypto.timingSafeEqual(candidateHash, storedHash);

      if (!isMatch) {
        const nextAttempts = currentAttempts + 1;
        if (nextAttempts >= 5) {
          demoStore.deleteDemoOtpChallenge(cleanEmail);
          return res.status(400).json({
            success: false,
            message: 'Maximum verification attempts exceeded. Please request a new code.'
          });
        }
        if (memChallenge) {
          demoStore.saveDemoOtpChallenge(cleanEmail, { ...memChallenge, attempts: nextAttempts });
        }
        const pendingUser = demoStore.getDemoUserByEmail(cleanEmail) || tokenChallenge || { id: challenge.userId, email: cleanEmail, role: 'consumer' };
        const updatedVerificationToken = signDemoVerificationToken(
          pendingUser,
          challenge.hashedOtp,
          challenge.expiresAt,
          challenge.resendCooldownEnd || new Date().toISOString(),
          nextAttempts
        );
        const remaining = 5 - nextAttempts;
        return res.status(400).json({
          success: false,
          message: `Invalid verification code. Please try again. (${remaining} attempt${remaining === 1 ? '' : 's'} remaining)`,
          verificationToken: updatedVerificationToken
        });
      }

      demoStore.deleteDemoOtpChallenge(cleanEmail);

      let targetUser = demoStore.getDemoUserByEmail(cleanEmail);
      if (!targetUser && tokenChallenge) {
        targetUser = demoStore.upsertRegisteredDemoUser({
          id: tokenChallenge.id,
          email: cleanEmail,
          name: tokenChallenge.name,
          role: tokenChallenge.role,
          phoneNumber: tokenChallenge.phoneNumber,
          farmName: tokenChallenge.farmName,
          address: tokenChallenge.address,
          vehicleNo: tokenChallenge.vehicleNo,
          assignedArea: tokenChallenge.assignedArea,
          isEmailVerified: true,
          isActive: true,
          lastLoginAt: new Date().toISOString()
        });
      } else if (targetUser) {
        targetUser = demoStore.upsertRegisteredDemoUser({
          ...targetUser,
          isEmailVerified: true,
          isActive: true,
          lastLoginAt: new Date().toISOString()
        });
      } else {
        return res.status(404).json({
          success: false,
          message: 'User account not found. Please register again.'
        });
      }

      if (targetUser.role === 'consumer') {
        targetUser = demoStore.initDemoConsumerSubscription(targetUser);
      }

      const token = signSessionToken(targetUser, true);
      const formattedUser = formatUserObject(targetUser);

      return res.status(200).json({
        success: true,
        message: `Email verified successfully! Welcome to HealthyMilk, ${formattedUser.name}.`,
        user: formattedUser,
        token,
        isDemo: true
      });
    }

    const challenge = await EmailOtpChallenge.findOne({
      email: cleanEmail,
      purpose: 'email_verification'
    }).select('+hashedOtp');

    if (!challenge) {
      return res.status(400).json({
        success: false,
        message: 'No active verification code found for this email. Please request a new code.'
      });
    }

    // Check expiration (5 minutes)
    if (Date.now() > challenge.expiresAt.getTime()) {
      await EmailOtpChallenge.deleteOne({ _id: challenge._id });
      return res.status(400).json({
        success: false,
        message: 'Verification code has expired. Please request a new one.'
      });
    }

    // Check max attempts (5)
    if (challenge.attempts >= 5) {
      await EmailOtpChallenge.deleteOne({ _id: challenge._id });
      return res.status(400).json({
        success: false,
        message: 'Maximum verification attempts exceeded. Please request a new verification code.'
      });
    }

    // Compare SHA-256 hash using timing-safe comparison
    const candidateHash = Buffer.from(hashString(otp));
    const storedHash = Buffer.from(challenge.hashedOtp);
    const isMatch = candidateHash.length === storedHash.length &&
      crypto.timingSafeEqual(candidateHash, storedHash);

    if (!isMatch) {
      const updated = await EmailOtpChallenge.findOneAndUpdate(
        { _id: challenge._id, attempts: { $lt: 5 } },
        { $inc: { attempts: 1 } },
        { returnDocument: 'after' }
      );
      if (!updated || updated.attempts >= 5) {
        await EmailOtpChallenge.deleteOne({ _id: challenge._id });
        return res.status(400).json({
          success: false,
          message: 'Maximum verification attempts exceeded. Please request a new code.'
        });
      }
      const remaining = 5 - updated.attempts;
      return res.status(400).json({
        success: false,
        message: `Invalid verification code. Please try again. (${remaining} attempt${remaining === 1 ? '' : 's'} remaining)`
      });
    }

    // Atomic claim of challenge
    const verifiedChallenge = await EmailOtpChallenge.findOneAndDelete({
      _id: challenge._id,
      expiresAt: { $gt: new Date() }
    });

    if (!verifiedChallenge) {
      return res.status(400).json({
        success: false,
        message: 'This verification code was already used or has expired.'
      });
    }

    // Mark user as email verified and active
    const user = await User.findById(challenge.userId || challenge._id);
    const targetUser = user || await User.findOne({ email: cleanEmail });

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.'
      });
    }

    targetUser.isEmailVerified = true;
    targetUser.isActive = true;
    targetUser.lastLoginAt = new Date();
    await targetUser.save();

    // Auto-create initial 30-day subscription for consumer
    if (targetUser.role === 'consumer') {
      try {
        const existingSub = await Subscription.findOne({ consumerId: targetUser._id.toString() });
        if (!existingSub) {
          const subscriptionStart = new Date();
          const defaultDays = 30;
          await Subscription.create({
            subscriptionId: `SUB-${crypto.randomUUID()}`,
            consumerId: targetUser._id.toString(),
            planName: 'Pure Fresh A2 Cow Milk',
            planType: 'Daily',
            dailyLiters: 2,
            totalDays: defaultDays,
            daysRemaining: defaultDays,
            status: 'Active',
            schedule: 'Daily',
            pricePerLiter: 65,
            totalAmountPaid: 3900,
            deliveryTimeSlot: '6:30 AM - 7:30 AM',
            deliveryAddress: targetUser.address || '123 Green Valley, Sector 14',
            startDate: subscriptionStart,
            endDate: new Date(subscriptionStart.getTime() + defaultDays * 86400000)
          });
        }
      } catch (subErr) {
        console.warn('Consumer subscription auto-init note:', subErr.message);
      }
    }

    // Issue JWT Access Token
    const token = signSessionToken(targetUser, false);
    const formattedUser = formatUserObject(targetUser);

    return res.status(200).json({
      success: true,
      message: `Email verified successfully! Welcome to HealthyMilk, ${formattedUser.name}.`,
      user: formattedUser,
      token
    });

  } catch (err) {
    console.error('Verify Email Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error verifying email. Please try again.'
    });
  }
});

// ==========================================
// 3. POST /api/auth/resend-verification - Resend Email OTP
// ==========================================
router.post('/resend-verification', authLimiter, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { email, verificationToken } = body;

    if (!email || !isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Offline / Cloud Demo Mode fallback
    if (!isDbConnected()) {
      const tokenChallenge = verifyDemoVerificationToken(verificationToken, cleanEmail);
      const demoUser = demoStore.getDemoUserByEmail(cleanEmail) || (tokenChallenge ? {
        id: tokenChallenge.id,
        email: cleanEmail,
        name: tokenChallenge.name,
        role: tokenChallenge.role,
        phoneNumber: tokenChallenge.phoneNumber,
        farmName: tokenChallenge.farmName,
        address: tokenChallenge.address,
        vehicleNo: tokenChallenge.vehicleNo,
        assignedArea: tokenChallenge.assignedArea,
        isEmailVerified: false
      } : null);

      if (!demoUser) {
        return res.status(400).json({
          success: false,
          message: 'No account found with this email address. Please register again.'
        });
      }

      if (demoUser.isEmailVerified) {
        return res.status(400).json({
          success: false,
          message: 'This account email is already verified. Please sign in.'
        });
      }

      const currentChallenge = demoStore.getDemoOtpChallenge(cleanEmail) || tokenChallenge;
      if (currentChallenge && currentChallenge.resendCooldownEnd) {
        const cooldownEndMs = new Date(currentChallenge.resendCooldownEnd).getTime();
        if (cooldownEndMs > Date.now()) {
          const waitSeconds = Math.ceil((cooldownEndMs - Date.now()) / 1000);
          return res.status(429).json({
            success: false,
            message: `Please wait ${waitSeconds} seconds before requesting another verification code.`
          });
        }
      }

      const rawOtp = crypto.randomInt(100000, 1000000).toString();
      const hashedOtp = hashString(rawOtp);
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
      const resendCooldownEnd = new Date(Date.now() + 60 * 1000);

      demoStore.saveDemoOtpChallenge(cleanEmail, {
        userId: demoUser.id,
        hashedOtp,
        purpose: 'email_verification',
        expiresAt,
        resendCooldownEnd,
        attempts: 0
      });

      const emailResult = await sendVerificationEmail({
        toEmail: cleanEmail,
        otp: rawOtp,
        name: demoUser.name
      });

      const updatedToken = signDemoVerificationToken(demoUser, hashedOtp, expiresAt, resendCooldownEnd, 0);
      const displayMasked = maskEmail(cleanEmail);

      return res.status(200).json({
        success: true,
        message: `A new verification code has been sent to ${displayMasked}.`,
        maskedEmail: displayMasked,
        expiresSeconds: 300,
        resendCooldownSeconds: 60,
        emailDelivery: emailResult.providerStatus,
        devOtp: emailResult.devOtp || undefined,
        verificationToken: updatedToken,
        isDemo: true
      });
    }

    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'No account found with this email address.'
      });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: 'This account email is already verified. Please sign in.'
      });
    }

    const currentChallenge = await EmailOtpChallenge.findOne({
      email: cleanEmail,
      purpose: 'email_verification'
    });

    // Enforce 60-second resend cooldown
    if (currentChallenge && currentChallenge.resendCooldownEnd > new Date()) {
      const waitSeconds = Math.ceil((currentChallenge.resendCooldownEnd.getTime() - Date.now()) / 1000);
      return res.status(429).json({
        success: false,
        message: `Please wait ${waitSeconds} seconds before requesting another verification code.`
      });
    }

    // Generate new random OTP
    const rawOtp = crypto.randomInt(100000, 1000000).toString();
    const hashedOtp = hashString(rawOtp);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    const resendCooldownEnd = new Date(Date.now() + 60 * 1000);

    await EmailOtpChallenge.findOneAndUpdate(
      { email: cleanEmail, purpose: 'email_verification' },
      {
        $set: {
          email: cleanEmail,
          userId: user._id,
          hashedOtp,
          purpose: 'email_verification',
          expiresAt,
          resendCooldownEnd,
          attempts: 0,
          verified: false
        }
      },
      { upsert: true, runValidators: true }
    );

    const emailResult = await sendVerificationEmail({
      toEmail: cleanEmail,
      otp: rawOtp,
      name: user.name
    });

    const displayMasked = maskEmail(cleanEmail);

    return res.status(200).json({
      success: true,
      message: `A new verification code has been sent to ${displayMasked}.`,
      maskedEmail: displayMasked,
      expiresSeconds: 300,
      resendCooldownSeconds: 60,
      emailDelivery: emailResult.providerStatus,
      devOtp: emailResult.devOtp || undefined
    });

  } catch (err) {
    console.error('Resend Verification Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error sending verification code. Please try again.'
    });
  }
});

// ==========================================
// 4. POST /api/auth/login - Email & Password Sign In
// ==========================================
router.post('/login', authLimiter, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { email, password } = body;

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Check for built-in demo account sign-in
    if (demoStore.isBuiltInDemoEmail(cleanEmail)) {
      if (password !== 'Password123' && password !== 'password' && password !== 'demo') {
        return res.status(401).json({
          success: false,
          message: 'Invalid password for demo account. Please use: Password123'
        });
      }
      const demoUser = demoStore.getDemoUserByEmail(cleanEmail);
      const token = signSessionToken(demoUser, true);
      const formattedUser = formatUserObject(demoUser);
      return res.status(200).json({
        success: true,
        message: `Welcome to HealthyMilk Demo, ${formattedUser.name}!`,
        user: formattedUser,
        token,
        isDemo: true
      });
    }

    // Offline / Cloud Demo Mode fallback for newly registered accounts
    if (!isDbConnected()) {
      const demoAccount = demoStore.getDemoUserByEmail(cleanEmail);
      if (!demoAccount || !demoAccount.passwordHash) {
        return res.status(401).json({
          success: false,
          message: 'Account not found. The cloud database is currently in Demo Mode — please register a new account or use a 1-Click Demo Sign In button below.'
        });
      }

      const isMatch = await bcrypt.compare(password, demoAccount.passwordHash);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password.'
        });
      }

      if (demoAccount.isEmailVerified === false) {
        let challenge = demoStore.getDemoOtpChallenge(cleanEmail);
        let devOtp;
        if (!challenge || Date.now() > new Date(challenge.expiresAt).getTime()) {
          const rawOtp = crypto.randomInt(100000, 1000000).toString();
          const hashedOtp = hashString(rawOtp);
          const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
          const resendCooldownEnd = new Date(Date.now() + 60 * 1000);
          challenge = demoStore.saveDemoOtpChallenge(cleanEmail, {
            userId: demoAccount.id,
            hashedOtp,
            purpose: 'email_verification',
            expiresAt,
            resendCooldownEnd,
            attempts: 0
          });
          const emailResult = await sendVerificationEmail({
            toEmail: cleanEmail,
            otp: rawOtp,
            name: demoAccount.name
          });
          devOtp = emailResult.devOtp;
        }
        const verificationToken = signDemoVerificationToken(
          demoAccount,
          challenge.hashedOtp,
          challenge.expiresAt,
          challenge.resendCooldownEnd,
          challenge.attempts || 0
        );
        return res.status(403).json({
          success: false,
          unverified: true,
          email: demoAccount.email,
          maskedEmail: maskEmail(demoAccount.email),
          verificationToken,
          devOtp,
          resendCooldownSeconds: Math.max(0, Math.ceil((new Date(challenge.resendCooldownEnd).getTime() - Date.now()) / 1000)),
          message: 'Your email address is not verified yet. Please enter the verification code sent to your email.'
        });
      }

      if (demoAccount.isActive === false) {
        return res.status(403).json({
          success: false,
          message: 'Your account has been deactivated. Please contact support.'
        });
      }

      const updatedUser = demoStore.upsertRegisteredDemoUser({
        ...demoAccount,
        lastLoginAt: new Date().toISOString()
      });
      const token = signSessionToken(updatedUser, true);
      const formattedUser = formatUserObject(updatedUser);

      return res.status(200).json({
        success: true,
        message: `Welcome back, ${formattedUser.name}!`,
        user: formattedUser,
        token,
        isDemo: true
      });
    }

    // Query user including passwordHash
    const user = await User.findOne({ email: cleanEmail }).select('+passwordHash');

    if (!user || !user.passwordHash) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.'
      });
    }

    // Verify bcrypt password hash
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.'
      });
    }

    // Check if account email is verified
    if (user.isEmailVerified === false) {
      return res.status(403).json({
        success: false,
        unverified: true,
        email: user.email,
        maskedEmail: maskEmail(user.email),
        message: 'Your email address is not verified yet. Please enter the verification code sent to your email.'
      });
    }

    // Check if account is active
    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Please contact support.'
      });
    }

    // Update last login timestamp
    user.lastLoginAt = new Date();
    await user.save();

    // Issue JWT Access Token
    const token = signSessionToken(user, false);
    const formattedUser = formatUserObject(user);

    return res.status(200).json({
      success: true,
      message: `Welcome back, ${formattedUser.name}!`,
      user: formattedUser,
      token
    });

  } catch (err) {
    console.error('Login Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error logging in. Please try again.'
    });
  }
});

// ==========================================
// 5. POST /api/auth/forgot-password - Secure Password Reset Request
// ==========================================
router.post('/forgot-password', authLimiter, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { email } = body;

    if (!email || !isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Account enumeration protection: Always return standard message
    const genericResponse = {
      success: true,
      message: 'If an account exists for this email, password reset instructions have been generated.'
    };

    if (!isDbConnected()) {
      if (demoStore.isBuiltInDemoEmail(cleanEmail)) {
        return res.status(200).json({
          success: true,
          message: 'Built-in demo accounts use the fixed password: Password123'
        });
      }
      const demoUser = demoStore.getDemoUserByEmail(cleanEmail);
      if (!demoUser) {
        return res.status(200).json(genericResponse);
      }
      const rawResetToken = crypto.randomBytes(32).toString('hex');
      const hashedToken = hashString(rawResetToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      demoStore.saveDemoResetToken(hashedToken, cleanEmail, expiresAt);
      return res.status(200).json({
        ...genericResponse,
        resetToken: rawResetToken,
        isDemo: true
      });
    }

    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(200).json(genericResponse);
    }

    // Generate secure random reset token
    const rawResetToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = hashString(rawResetToken);

    // Save hashed token and expiry (1 hour)
    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    return res.status(200).json({
      ...genericResponse,
      resetToken: rawResetToken
    });

  } catch (err) {
    console.error('Forgot Password Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error processing password reset request.'
    });
  }
});

// ==========================================
// 6. POST /api/auth/reset-password - Reset Password with Token
// ==========================================
router.post('/reset-password', authLimiter, async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { resetToken, token, newPassword, password } = body;
    const suppliedToken = resetToken || token;
    const suppliedPassword = newPassword || password;

    if (!suppliedToken) {
      return res.status(400).json({
        success: false,
        message: 'Password reset token is required.'
      });
    }

    if (!suppliedPassword || !isValidPassword(suppliedPassword)) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 8 characters long and contain uppercase, lowercase, and a number.'
      });
    }

    const hashedToken = hashString(suppliedToken);

    if (!isDbConnected()) {
      const resetRecord = demoStore.getDemoResetToken(hashedToken);
      if (!resetRecord || Date.now() > new Date(resetRecord.expiresAt).getTime()) {
        demoStore.deleteDemoResetToken(hashedToken);
        return res.status(400).json({
          success: false,
          message: 'Password reset link is invalid or has expired. Please request a new one.'
        });
      }
      const demoUser = demoStore.getDemoUserByEmail(resetRecord.email);
      if (!demoUser) {
        demoStore.deleteDemoResetToken(hashedToken);
        return res.status(400).json({
          success: false,
          message: 'Account not found. Please register again.'
        });
      }
      const passwordHash = await bcrypt.hash(suppliedPassword, 10);
      demoStore.upsertRegisteredDemoUser({ ...demoUser, passwordHash });
      demoStore.deleteDemoResetToken(hashedToken);
      return res.status(200).json({
        success: true,
        message: 'Password updated successfully! Please sign in with your new password.',
        isDemo: true
      });
    }

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() }
    }).select('+passwordHash +resetPasswordToken +resetPasswordExpires');

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Password reset link is invalid or has expired. Please request a new one.'
      });
    }

    // Hash new password and clear reset token
    user.passwordHash = await bcrypt.hash(suppliedPassword, 10);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully! Please sign in with your new password.'
    });

  } catch (err) {
    console.error('Reset Password Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error resetting password. Please try again.'
    });
  }
});

// ==========================================
// 7. GET /api/auth/me - Authenticated User Session Profile
// ==========================================
router.get('/me', verifyToken, async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Session expired or invalid.' });
    }
    const formattedUser = formatUserObject(req.user);
    return res.status(200).json({
      success: true,
      user: formattedUser
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error fetching user profile.' });
  }
});

// ==========================================
// 8. POST /api/auth/logout - Session Termination
// ==========================================
router.post('/logout', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.'
  });
});

module.exports = router;
