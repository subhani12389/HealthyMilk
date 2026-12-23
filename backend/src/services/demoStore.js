// In-memory demo data store for HealthyMilk
// Provides full realistic data and state mutations when running in demo mode or when cloud database is offline

const crypto = require('crypto');

const DEMO_USERS = {
  farmer: {
    id: 'demo_farmer_001',
    _id: 'demo_farmer_001',
    email: 'farmer@healthymilk.com',
    name: 'Ramesh Patel',
    role: 'farmer',
    phoneNumber: '+91 98765 11001',
    phone: '+91 98765 11001',
    farmName: 'Patel Organic Dairy Farm',
    location: 'Kaira Valley, Anand, Gujarat',
    cattleCount: 28,
    rating: 4.9,
    balance: 14250.00,
    isActive: true,
    isEmailVerified: true,
    isPhoneVerified: true,
    isDemo: true,
    bankDetails: {
      accountNo: 'XXXX-XXXX-8921',
      ifsc: 'SBIN0004123',
      bankName: 'State Bank of India'
    },
    createdAt: '2026-01-15T08:00:00.000Z'
  },
  delivery_agent: {
    id: 'demo_agent_001',
    _id: 'demo_agent_001',
    email: 'agent@healthymilk.com',
    name: 'John Doe',
    role: 'delivery_agent',
    phoneNumber: '+91 91234 56789',
    phone: '+91 91234 56789',
    assignedArea: 'Sector 14 & Green Valley',
    vehicleNo: 'GJ-07-MK-4421',
    status: 'Active',
    balance: 3450.00,
    totalDeliveries: 142,
    rating: 4.95,
    isActive: true,
    isEmailVerified: true,
    isPhoneVerified: true,
    isDemo: true,
    bankDetails: {
      accountNo: 'XXXX-XXXX-3341',
      ifsc: 'HDFC0001290',
      bankName: 'HDFC Bank'
    },
    createdAt: '2026-02-01T09:00:00.000Z'
  },
  consumer: {
    id: 'demo_consumer_001',
    _id: 'demo_consumer_001',
    email: 'consumer@healthymilk.com',
    name: 'Priya Sharma',
    role: 'consumer',
    phoneNumber: '+91 98765 43210',
    phone: '+91 98765 43210',
    address: 'Apt 402, Green Acres Heights, Sector 14, Anand',
    balance: 0,
    isActive: true,
    isEmailVerified: true,
    isPhoneVerified: true,
    isDemo: true,
    subscription: {
      id: 'sub_demo_101',
      subscriptionId: 'SUB-DEMO-A2-COW',
      planName: 'Pure A2 Cow Milk (Fresh Daily)',
      planType: 'Daily',
      dailyLiters: 2,
      totalDays: 30,
      daysRemaining: 22,
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      status: 'Active',
      schedule: 'Daily',
      pricePerLiter: 65,
      totalAmountPaid: 3900,
      deliveryTimeSlot: '6:30 AM - 7:30 AM',
      deliveryAddress: 'Apt 402, Green Acres Heights, Sector 14, Anand'
    },
    createdAt: '2026-03-10T10:00:00.000Z'
  },
  admin: {
    id: 'demo_admin_001',
    _id: 'demo_admin_001',
    email: 'admin@healthymilk.com',
    name: 'System Administrator',
    role: 'admin',
    phoneNumber: '+91 90000 00001',
    phone: '+91 90000 00001',
    isActive: true,
    isEmailVerified: true,
    isPhoneVerified: true,
    isDemo: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  }
};

let demoBatches = [
  {
    _id: 'batch_demo_001',
    id: 'batch_demo_001',
    batchId: 'BATCH-2026-1001',
    farmerId: 'demo_farmer_001',
    farmerName: 'Patel Organic Dairy Farm',
    farmerLocation: 'Kaira Valley, Anand, Gujarat',
    liters: 45,
    status: 'In Transit',
    collectionDate: new Date(Date.now() - 3600000 * 2).toISOString(),
    assignedAgentId: 'demo_agent_001',
    assignedAgentName: 'John Doe',
    notes: 'Morning pure A2 harvest - clean and chilled',
    qualityTest: {
      testedBy: 'demo_agent_001',
      agentName: 'John Doe',
      testedAt: new Date(Date.now() - 3600000).toISOString(),
      fatPercentage: 4.5,
      snfPercentage: 8.8,
      lactometerReading: 29.5,
      temperature: 4.2,
      qualityScore: 98,
      ratePerLiter: 55,
      totalPrice: 2475,
      accepted: true
    },
    auditTrail: [
      { status: 'Requested', timestamp: new Date(Date.now() - 3600000 * 4).toISOString(), actor: 'Ramesh Patel', notes: 'Pickup requested' },
      { status: 'In Transit', timestamp: new Date(Date.now() - 3600000).toISOString(), actor: 'John Doe', notes: 'Quality verified & collected' }
    ]
  },
  {
    _id: 'batch_demo_002',
    id: 'batch_demo_002',
    batchId: 'BATCH-2026-1002',
    farmerId: 'demo_farmer_001',
    farmerName: 'Patel Organic Dairy Farm',
    farmerLocation: 'Kaira Valley, Anand, Gujarat',
    liters: 50,
    status: 'Delivered',
    collectionDate: new Date(Date.now() - 86400000).toISOString(),
    assignedAgentId: 'demo_agent_001',
    assignedAgentName: 'John Doe',
    notes: 'Evening batch - pasteurized grade',
    qualityTest: {
      testedBy: 'demo_agent_001',
      agentName: 'John Doe',
      testedAt: new Date(Date.now() - 86400000 + 3600000).toISOString(),
      fatPercentage: 4.6,
      snfPercentage: 8.9,
      lactometerReading: 30.0,
      temperature: 3.8,
      qualityScore: 99,
      ratePerLiter: 55,
      totalPrice: 2750,
      accepted: true
    },
    auditTrail: [
      { status: 'Requested', timestamp: new Date(Date.now() - 86400000).toISOString(), actor: 'Ramesh Patel' },
      { status: 'In Transit', timestamp: new Date(Date.now() - 86400000 + 3600000).toISOString(), actor: 'John Doe' },
      { status: 'Delivered', timestamp: new Date(Date.now() - 86400000 + 7200000).toISOString(), actor: 'John Doe' }
    ]
  },
  {
    _id: 'batch_demo_003',
    id: 'batch_demo_003',
    batchId: 'BATCH-2026-1003',
    farmerId: 'demo_farmer_001',
    farmerName: 'Patel Organic Dairy Farm',
    farmerLocation: 'Kaira Valley, Anand, Gujarat',
    liters: 42,
    status: 'Accepted',
    collectionDate: new Date(Date.now() - 86400000 * 2).toISOString(),
    assignedAgentId: 'demo_agent_001',
    assignedAgentName: 'John Doe',
    notes: 'Morning harvest batch',
    qualityTest: {
      testedBy: 'demo_agent_001',
      agentName: 'John Doe',
      testedAt: new Date(Date.now() - 86400000 * 2 + 3600000).toISOString(),
      fatPercentage: 4.4,
      snfPercentage: 8.7,
      lactometerReading: 29.0,
      temperature: 4.0,
      qualityScore: 97,
      ratePerLiter: 55,
      totalPrice: 2310,
      accepted: true
    },
    auditTrail: [
      { status: 'Requested', timestamp: new Date(Date.now() - 86400000 * 2).toISOString(), actor: 'Ramesh Patel' },
      { status: 'Accepted', timestamp: new Date(Date.now() - 86400000 * 2 + 3600000).toISOString(), actor: 'John Doe' }
    ]
  },
  {
    _id: 'batch_demo_004',
    id: 'batch_demo_004',
    batchId: 'BATCH-2026-1004',
    farmerId: 'demo_farmer_001',
    farmerName: 'Patel Organic Dairy Farm',
    farmerLocation: 'Kaira Valley, Anand, Gujarat',
    liters: 30,
    status: 'Rejected',
    collectionDate: new Date(Date.now() - 86400000 * 3).toISOString(),
    assignedAgentId: 'demo_agent_001',
    assignedAgentName: 'John Doe',
    notes: 'Flagged by agent for low SNF reading',
    rejectionReason: 'Low quality reading',
    quarantined: true,
    qualityTest: {
      testedBy: 'demo_agent_001',
      agentName: 'John Doe',
      testedAt: new Date(Date.now() - 86400000 * 3 + 3600000).toISOString(),
      fatPercentage: 3.2,
      snfPercentage: 7.1,
      lactometerReading: 24.0,
      temperature: 12.5,
      qualityScore: 58,
      ratePerLiter: 0,
      totalPrice: 0,
      accepted: false
    },
    auditTrail: [
      { status: 'Requested', timestamp: new Date(Date.now() - 86400000 * 3).toISOString(), actor: 'Ramesh Patel' },
      { status: 'Rejected', timestamp: new Date(Date.now() - 86400000 * 3 + 3600000).toISOString(), actor: 'John Doe', notes: 'Temperature and SNF out of acceptable bounds' }
    ]
  }
];

let demoTransactions = [
  {
    _id: 'tx_demo_001',
    id: 'tx_demo_001',
    userId: 'demo_farmer_001',
    farmerId: 'demo_farmer_001',
    amount: 2750,
    type: 'Credit (Milk Deposit)',
    date: 'Yesterday',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    status: 'Completed',
    reference: 'DEP-9021-PATEL'
  },
  {
    _id: 'tx_demo_002',
    id: 'tx_demo_002',
    userId: 'demo_farmer_001',
    farmerId: 'demo_farmer_001',
    amount: 2310,
    type: 'Credit (Milk Deposit)',
    date: '2 days ago',
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    status: 'Completed',
    reference: 'DEP-9020-PATEL'
  },
  {
    _id: 'tx_demo_003',
    id: 'tx_demo_003',
    userId: 'demo_agent_001',
    agentId: 'demo_agent_001',
    amount: 150,
    type: 'Credit (Agent Delivery Fee)',
    date: 'Today',
    createdAt: new Date(Date.now() - 3600000).toISOString(),
    status: 'Completed',
    reference: 'AG-COMM-4412'
  }
];

let demoDeliveries = [
  {
    _id: 'del_demo_001',
    id: 'del_demo_001',
    orderId: 'ORD-DEMO-701',
    consumerId: 'demo_consumer_001',
    consumerName: 'Priya Sharma',
    address: 'Apt 402, Green Acres Heights, Sector 14, Anand',
    farmerName: 'Patel Organic Dairy Farm',
    liters: 2,
    milkType: 'Pure A2 Cow Milk',
    status: 'Out for Delivery',
    timeSlot: '6:30 AM - 7:30 AM',
    eta: '07:15 AM',
    agentId: 'demo_agent_001',
    agentName: 'John Doe',
    dateStr: 'Today',
    scheduledDate: new Date().toISOString()
  },
  {
    _id: 'del_demo_002',
    id: 'del_demo_002',
    orderId: 'ORD-DEMO-702',
    consumerId: 'demo_consumer_001',
    consumerName: 'Priya Sharma',
    address: 'Apt 402, Green Acres Heights, Sector 14, Anand',
    farmerName: 'Patel Organic Dairy Farm',
    liters: 2,
    milkType: 'Pure A2 Cow Milk',
    status: 'Delivered',
    timeSlot: '6:30 AM - 7:30 AM',
    agentId: 'demo_agent_001',
    agentName: 'John Doe',
    dateStr: 'Yesterday',
    deliveredAt: new Date(Date.now() - 86400000 + 3600000 * 2).toISOString(),
    scheduledDate: new Date(Date.now() - 86400000).toISOString()
  }
];

let demoNotifications = [
  {
    _id: 'notif_demo_001',
    id: 'notif_demo_001',
    userId: 'demo_farmer_001',
    title: 'Milk Batch Picked Up',
    message: '45 Liters of fresh milk was tested & picked up by Delivery Agent John Doe. Quality Score: 98/100.',
    time: '2 hours ago',
    read: false,
    type: 'success',
    createdAt: new Date(Date.now() - 7200000).toISOString()
  },
  {
    _id: 'notif_demo_002',
    id: 'notif_demo_002',
    userId: 'demo_farmer_001',
    title: 'Payout Processed',
    message: '₹2,750 deposit has been credited to your dairy balance for Batch BATCH-2026-1002.',
    time: 'Yesterday',
    read: true,
    type: 'info',
    createdAt: new Date(Date.now() - 86400000).toISOString()
  },
  {
    _id: 'notif_demo_003',
    id: 'notif_demo_003',
    userId: 'demo_consumer_001',
    title: 'Morning Milk Out for Delivery',
    message: 'Your daily 2L A2 Cow Milk is on the way with Agent John Doe. Expected arrival: 7:15 AM.',
    time: '1 hour ago',
    read: false,
    type: 'info',
    createdAt: new Date(Date.now() - 3600000).toISOString()
  },
  {
    _id: 'notif_demo_004',
    id: 'notif_demo_004',
    userId: 'demo_agent_001',
    title: 'Commission Credited',
    message: '₹150 delivery commission credited to your wallet for Sector 14 routes.',
    time: '3 hours ago',
    read: false,
    type: 'success',
    createdAt: new Date(Date.now() - 10800000).toISOString()
  }
];

const DEMO_PRODUCTS = [
  {
    id: 'prod_1',
    name: 'Pure A2 Cow Milk',
    description: 'Farm-fresh, non-homogenized natural A2 milk collected directly from verified Gir cows.',
    pricePerLiter: 65,
    unit: 'Litre',
    category: 'Cow Milk',
    inStock: true,
    rating: 4.9,
    farmerName: 'Patel Organic Dairy Farm',
    fatPercentage: 4.5,
    snfPercentage: 8.8
  },
  {
    id: 'prod_2',
    name: 'Creamy Buffalo Milk',
    description: 'Rich, thick, full-cream buffalo milk perfect for traditional sweets, curds, and paneer.',
    pricePerLiter: 75,
    unit: 'Litre',
    category: 'Buffalo Milk',
    inStock: true,
    rating: 4.8,
    farmerName: 'Patel Organic Dairy Farm',
    fatPercentage: 6.8,
    snfPercentage: 9.2
  },
  {
    id: 'prod_3',
    name: 'Traditional Bilona Desi Ghee',
    description: 'Slow-cooked golden aromatic ghee hand-churned from cultured A2 curd using the wooden Bilona method.',
    pricePerLiter: 650,
    unit: '500ml Jar',
    category: 'Ghee',
    inStock: true,
    rating: 5.0,
    farmerName: 'Patel Organic Dairy Farm'
  },
  {
    id: 'prod_4',
    name: 'Fresh Organic Malai Paneer',
    description: 'Velvety-soft artisanal cottage cheese made fresh every morning without any preservatives.',
    pricePerLiter: 120,
    unit: '250g Pack',
    category: 'Paneer',
    inStock: true,
    rating: 4.9,
    farmerName: 'Patel Organic Dairy Farm'
  }
];

// Runtime in-memory stores for newly registered users when running without MongoDB
const registeredDemoUsers = new Map(); // email -> user record (includes passwordHash, never returned by formatUserObject)
const demoOtpChallenges = new Map();   // email -> { email, userId, hashedOtp, purpose, expiresAt, resendCooldownEnd, attempts }
const demoResetTokens = new Map();     // hashedToken -> { email, expiresAt }

const BUILT_IN_DEMO_EMAILS = new Set([
  'farmer@healthymilk.com',
  'agent@healthymilk.com',
  'delivery@healthymilk.com',
  'consumer@healthymilk.com',
  'admin@healthymilk.com'
]);

function normalizeEmail(email) {
  return String(email || '').toLowerCase().trim();
}

function isBuiltInDemoEmail(email) {
  return BUILT_IN_DEMO_EMAILS.has(normalizeEmail(email));
}

// Helper: Check if an email or user ID belongs to the demo set (built-in or registered in demo mode)
function isDemoUser(idOrEmail) {
  if (!idOrEmail) return false;
  const str = normalizeEmail(idOrEmail);
  if (str.startsWith('demo_') || str.includes('demo_')) return true;
  if (BUILT_IN_DEMO_EMAILS.has(str)) return true;
  if (registeredDemoUsers.has(str)) return true;
  for (const user of registeredDemoUsers.values()) {
    if (String(user.id).toLowerCase() === str || String(user._id).toLowerCase() === str) {
      return true;
    }
  }
  return false;
}

function getDemoUserByEmail(email) {
  const clean = normalizeEmail(email);
  if (clean === 'farmer@healthymilk.com') return { ...DEMO_USERS.farmer };
  if (clean === 'agent@healthymilk.com' || clean === 'delivery@healthymilk.com') return { ...DEMO_USERS.delivery_agent };
  if (clean === 'consumer@healthymilk.com') return { ...DEMO_USERS.consumer };
  if (clean === 'admin@healthymilk.com') return { ...DEMO_USERS.admin };
  const registered = registeredDemoUsers.get(clean);
  return registered ? { ...registered } : null;
}

function getDemoUserById(id) {
  const str = String(id || '');
  for (const key of Object.keys(DEMO_USERS)) {
    if (DEMO_USERS[key].id === str || DEMO_USERS[key]._id === str) {
      return { ...DEMO_USERS[key] };
    }
  }
  for (const user of registeredDemoUsers.values()) {
    if (String(user.id) === str || String(user._id) === str) {
      return { ...user };
    }
  }
  return null;
}

function upsertRegisteredDemoUser(userData) {
  const cleanEmail = normalizeEmail(userData.email);
  const existing = registeredDemoUsers.get(cleanEmail);
  const stableId = existing?.id || userData.id || `demo_user_${crypto.createHash('sha256').update(cleanEmail).digest('hex').slice(0, 12)}`;
  const role = userData.role === 'agent' ? 'delivery_agent' : (userData.role || existing?.role || 'consumer');
  const now = new Date().toISOString();

  const record = {
    ...(existing || {}),
    ...userData,
    id: stableId,
    _id: stableId,
    email: cleanEmail,
    role,
    phoneNumber: userData.phoneNumber !== undefined ? userData.phoneNumber : (existing?.phoneNumber || ''),
    phone: userData.phoneNumber !== undefined ? userData.phoneNumber : (existing?.phone || ''),
    countryCode: userData.countryCode || existing?.countryCode || '+91',
    farmName: userData.farmName !== undefined ? userData.farmName : (existing?.farmName || (role === 'farmer' ? `${userData.name || 'My'}'s Dairy Farm` : '')),
    location: userData.location || existing?.location || 'Kaira Valley, Anand',
    address: userData.address !== undefined ? userData.address : (existing?.address || (role === 'consumer' ? '123 Green Valley, Sector 14' : '')),
    vehicleNo: userData.vehicleNo !== undefined ? userData.vehicleNo : (existing?.vehicleNo || (role === 'delivery_agent' ? 'GJ-07-MK-4421' : '')),
    assignedArea: userData.assignedArea !== undefined ? userData.assignedArea : (existing?.assignedArea || (role === 'delivery_agent' ? 'Sector 14 & Green Valley' : '')),
    cattleCount: userData.cattleCount ?? existing?.cattleCount ?? 15,
    balance: userData.balance ?? existing?.balance ?? 0,
    rating: userData.rating ?? existing?.rating ?? 5.0,
    totalDeliveries: userData.totalDeliveries ?? existing?.totalDeliveries ?? 0,
    bankDetails: userData.bankDetails || existing?.bankDetails || {
      accountNo: 'XXXX-XXXX-8921',
      ifsc: 'SBIN0004123',
      bankName: 'State Bank of India'
    },
    isActive: userData.isActive !== undefined ? userData.isActive : (existing?.isActive ?? true),
    isEmailVerified: userData.isEmailVerified !== undefined ? userData.isEmailVerified : (existing?.isEmailVerified ?? false),
    isPhoneVerified: userData.isPhoneVerified !== undefined ? userData.isPhoneVerified : true,
    isDemo: true,
    createdAt: existing?.createdAt || userData.createdAt || now,
    updatedAt: now
  };

  registeredDemoUsers.set(cleanEmail, record);
  return { ...record };
}

function initDemoConsumerSubscription(user) {
  if (!user || user.role !== 'consumer') return user;
  if (user.subscription) return user;
  const start = new Date();
  const defaultDays = 30;
  const subId = `SUB-${crypto.randomUUID()}`;
  const sub = {
    id: subId,
    subscriptionId: subId,
    consumerId: user.id,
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
    deliveryAddress: user.address || '123 Green Valley, Sector 14',
    startDate: start.toISOString(),
    endDate: new Date(start.getTime() + defaultDays * 86400000).toISOString()
  };
  const updated = upsertRegisteredDemoUser({ ...user, subscription: sub });
  return updated;
}

function saveDemoOtpChallenge(email, challenge) {
  const cleanEmail = normalizeEmail(email);
  const stored = {
    ...challenge,
    email: cleanEmail,
    expiresAt: challenge.expiresAt instanceof Date ? challenge.expiresAt.toISOString() : challenge.expiresAt,
    resendCooldownEnd: challenge.resendCooldownEnd instanceof Date ? challenge.resendCooldownEnd.toISOString() : challenge.resendCooldownEnd,
    attempts: Number(challenge.attempts || 0)
  };
  demoOtpChallenges.set(cleanEmail, stored);
  return { ...stored };
}

function getDemoOtpChallenge(email) {
  const challenge = demoOtpChallenges.get(normalizeEmail(email));
  return challenge ? { ...challenge } : null;
}

function deleteDemoOtpChallenge(email) {
  return demoOtpChallenges.delete(normalizeEmail(email));
}

function saveDemoResetToken(hashedToken, email, expiresAt) {
  const stored = {
    email: normalizeEmail(email),
    expiresAt: expiresAt instanceof Date ? expiresAt.toISOString() : expiresAt
  };
  demoResetTokens.set(hashedToken, stored);
  return stored;
}

function getDemoResetToken(hashedToken) {
  const stored = demoResetTokens.get(hashedToken);
  return stored ? { ...stored } : null;
}

function deleteDemoResetToken(hashedToken) {
  return demoResetTokens.delete(hashedToken);
}

// Reconstruct a minimal sanitized user from a server-verified JWT when serverless memory is cold
function buildDemoUserFromTokenPayload(decoded) {
  if (!decoded || !decoded.id || !decoded.email) return null;
  const role = decoded.role === 'agent' ? 'delivery_agent' : (decoded.role || 'consumer');
  return {
    id: decoded.id,
    _id: decoded.id,
    email: normalizeEmail(decoded.email),
    name: decoded.name || (role === 'farmer' ? 'Farmer User' : role === 'delivery_agent' ? 'Delivery Agent' : role === 'admin' ? 'System Admin' : 'Consumer User'),
    role,
    phoneNumber: decoded.phoneNumber || '',
    phone: decoded.phoneNumber || '',
    countryCode: '+91',
    farmName: decoded.farmName || (role === 'farmer' ? `${decoded.name || 'My'}'s Dairy Farm` : ''),
    location: decoded.location || 'Kaira Valley, Anand',
    address: decoded.address || (role === 'consumer' ? '123 Green Valley, Sector 14' : ''),
    vehicleNo: decoded.vehicleNo || (role === 'delivery_agent' ? 'GJ-07-MK-4421' : ''),
    assignedArea: decoded.assignedArea || (role === 'delivery_agent' ? 'Sector 14 & Green Valley' : ''),
    balance: 0,
    rating: 5.0,
    cattleCount: 15,
    totalDeliveries: 0,
    bankDetails: {
      accountNo: 'XXXX-XXXX-8921',
      ifsc: 'SBIN0004123',
      bankName: 'State Bank of India'
    },
    subscription: role === 'consumer' ? DEMO_USERS.consumer.subscription : null,
    isActive: true,
    isEmailVerified: true,
    isPhoneVerified: true,
    isDemo: true
  };
}


// Farmer Dashboard Handlers
function getFarmerDashboard(farmerId, query = {}) {
  const farmer = getDemoUserById(farmerId) || DEMO_USERS.farmer;
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit) || 10));

  const totalLitersAllTime = demoBatches
    .filter(b => ['Accepted', 'In Transit', 'Delivered'].includes(b.status))
    .reduce((sum, b) => sum + (b.liters || 0), 0);

  const totalEarningsAllTime = demoBatches
    .filter(b => ['Accepted', 'In Transit', 'Delivered'].includes(b.status))
    .reduce((sum, b) => sum + (b.qualityTest?.totalPrice || 0), 0);

  const acceptedCount = demoBatches.filter(b => ['Accepted', 'Delivered'].includes(b.status)).length;
  const rejectedCount = demoBatches.filter(b => b.status === 'Rejected').length;

  return {
    success: true,
    farmer: {
      id: farmer.id,
      name: farmer.name,
      farmName: farmer.farmName,
      location: farmer.location,
      balance: farmer.balance,
      rating: farmer.rating,
      cattleCount: farmer.cattleCount,
      bankDetails: farmer.bankDetails,
      stats: {
        totalLiters: totalLitersAllTime,
        totalEarnings: totalEarningsAllTime,
        activeBatches: demoBatches.filter(b => ['Requested', 'In Transit'].includes(b.status)).length,
        rejectedBatches: rejectedCount
      }
    },
    todayBatch: demoBatches[0] || null,
    batches: demoBatches.slice((page - 1) * limit, page * limit),
    totalBatches: demoBatches.length,
    recentTransactions: demoTransactions.slice(0, 5),
    isDemo: true
  };
}

function getFarmerHistory(farmerId, query = {}) {
  return {
    success: true,
    history: demoBatches,
    transactions: demoTransactions,
    totalBatches: demoBatches.length,
    totalTransactions: demoTransactions.length,
    isDemo: true
  };
}

function requestPickup(farmerId, body = {}) {
  const farmer = getDemoUserById(farmerId) || DEMO_USERS.farmer;
  const liters = Number(body.liters) || 30;
  const newBatch = {
    _id: `batch_demo_${Date.now()}`,
    id: `batch_demo_${Date.now()}`,
    batchId: `BATCH-2026-${Math.floor(1000 + Math.random() * 9000)}`,
    farmerId: farmer.id,
    farmerName: farmer.farmName,
    farmerLocation: farmer.location,
    liters,
    status: 'Requested',
    collectionDate: new Date().toISOString(),
    notes: body.notes || 'Fresh morning batch ready for inspection',
    auditTrail: [
      { status: 'Requested', timestamp: new Date().toISOString(), actor: farmer.name, notes: 'Pickup scheduled' }
    ]
  };
  demoBatches.unshift(newBatch);
  return {
    success: true,
    message: `Pickup request created successfully for ${liters}L of milk.`,
    batch: newBatch,
    isDemo: true
  };
}

function requestFarmerPayout(farmerId, body = {}) {
  const farmer = DEMO_USERS.farmer;
  const amount = Number(body.amount) || 1000;
  if (amount > farmer.balance) {
    return { success: false, message: 'Insufficient balance for withdrawal.' };
  }
  farmer.balance -= amount;
  const newTx = {
    _id: `tx_demo_${Date.now()}`,
    id: `tx_demo_${Date.now()}`,
    userId: farmer.id,
    farmerId: farmer.id,
    amount,
    type: 'Bank Withdrawal',
    date: 'Just now',
    createdAt: new Date().toISOString(),
    status: 'Completed',
    reference: `WTH-PATEL-${Date.now().toString().slice(-4)}`
  };
  demoTransactions.unshift(newTx);
  return {
    success: true,
    message: `₹${amount.toLocaleString()} payout processed to ${farmer.bankDetails.bankName}.`,
    remainingBalance: farmer.balance,
    transaction: newTx,
    isDemo: true
  };
}

// Consumer Dashboard Handlers
function getConsumerDashboard(consumerId, query = {}) {
  const consumer = getDemoUserById(consumerId) || DEMO_USERS.consumer;
  return {
    success: true,
    consumer: {
      id: consumer.id,
      name: consumer.name,
      email: consumer.email,
      phone: consumer.phone,
      address: consumer.address,
      subscription: consumer.subscription
    },
    subscription: consumer.subscription,
    deliveries: demoDeliveries,
    totalDeliveries: demoDeliveries.length,
    recentOrders: demoDeliveries,
    isDemo: true
  };
}

// Delivery Agent Dashboard Handlers
function getDeliveryDashboard(agentId, query = {}) {
  const agent = getDemoUserById(agentId) || DEMO_USERS.delivery_agent;
  return {
    success: true,
    agent: {
      id: agent.id,
      name: agent.name,
      email: agent.email,
      phone: agent.phone,
      vehicleNo: agent.vehicleNo,
      assignedArea: agent.assignedArea,
      balance: agent.balance,
      totalDeliveries: agent.totalDeliveries,
      rating: agent.rating,
      bankDetails: agent.bankDetails
    },
    pickupTasks: demoBatches.filter(b => ['Requested', 'In Transit'].includes(b.status)),
    deliveryTasks: demoDeliveries,
    completedToday: 4,
    commissionToday: 200,
    isDemo: true
  };
}

// Admin Dashboard Handlers
function getAdminDashboard() {
  const totalLiters = demoBatches.reduce((sum, b) => sum + (b.liters || 0), 0);
  const acceptedBatches = demoBatches.filter(b => ['Accepted', 'Delivered'].includes(b.status)).length;
  const rejectedBatches = demoBatches.filter(b => b.status === 'Rejected').length;
  const totalTested = acceptedBatches + rejectedBatches;
  const qualityScoreAvg = totalTested > 0 ? 98.4 : 98.0;

  return {
    success: true,
    metrics: {
      totalFarmers: 1,
      totalConsumers: 1,
      totalAgents: 1,
      totalLitersProcessed: totalLiters,
      activeBatchesCount: demoBatches.filter(b => ['Requested', 'In Transit'].includes(b.status)).length,
      averageQualityScore: qualityScoreAvg,
      quarantinedBatchesCount: rejectedBatches,
      systemHealth: 'Optimal'
    },
    recentBatches: demoBatches.slice(0, 10),
    quarantinedBatches: demoBatches.filter(b => b.status === 'Rejected'),
    isDemo: true
  };
}

module.exports = {
  DEMO_USERS,
  DEMO_PRODUCTS,
  isBuiltInDemoEmail,
  isDemoUser,
  getDemoUserByEmail,
  getDemoUserById,
  upsertRegisteredDemoUser,
  initDemoConsumerSubscription,
  saveDemoOtpChallenge,
  getDemoOtpChallenge,
  deleteDemoOtpChallenge,
  saveDemoResetToken,
  getDemoResetToken,
  deleteDemoResetToken,
  buildDemoUserFromTokenPayload,
  getFarmerDashboard,
  getFarmerHistory,
  requestPickup,
  requestFarmerPayout,
  getConsumerDashboard,
  getDeliveryDashboard,
  getAdminDashboard
};
