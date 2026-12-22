const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { User, Opportunity, Application } = require("./models");

const router = express.Router();
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const validId = id => mongoose.isValidObjectId(id);

const sign = user => jwt.sign(
  { id: String(user._id), name: user.name, role: user.role },
  process.env.JWT_SECRET,
  { expiresIn: "7d" }
);

const publicUser = user => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role
});

const auth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Please log in" });
  }

  let decoded;
  try {
    decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }

  const user = await User.findById(decoded.id);
  if (!user) return res.status(401).json({ message: "User account not found" });

  req.user = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role
  };
  next();
});

const organizerOnly = (req, res, next) => {
  if (req.user.role !== "organizer") {
    return res.status(403).json({ message: "Only organizers can perform this action" });
  }
  next();
};

// Register a student or organizer.
router.post("/auth/register", asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body || {};

  if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({ message: "Name, email and password are required" });
  }
  if (name.trim().length < 2 || name.trim().length > 100) {
    return res.status(400).json({ message: "Name must contain 2 to 100 characters" });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ message: "Please enter a valid email" });
  }
  if (password.length < 6 || password.length > 128) {
    return res.status(400).json({ message: "Password must contain 6 to 128 characters" });
  }
  if (role && !["student", "organizer"].includes(role)) {
    return res.status(400).json({ message: "Invalid account role" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (await User.findOne({ email: normalizedEmail })) {
    return res.status(409).json({ message: "Email is already registered" });
  }

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password,
    role: role || "student"
  });

  res.status(201).json({
    message: "Registration successful",
    token: sign(user),
    user: publicUser(user)
  });
}));

// Login.
router.post("/auth/login", asyncHandler(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  const user = await User.findOne({ email }).select("+password");
  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }

  res.json({ message: "Login successful", token: sign(user), user: publicUser(user) });
}));

// Opportunity statistics. Keep this route before /opportunities/:id.
router.get("/opportunities/stats", asyncHandler(async (req, res) => {
  const stats = await Opportunity.aggregate([
    { $group: { _id: "$type", count: { $sum: 1 } } },
    { $sort: { count: -1 } }
  ]);
  res.json(stats.map(item => ({ type: item._id, count: item.count })));
}));

// List and search opportunities.
router.get("/opportunities", asyncHandler(async (req, res) => {
  const { q, type } = req.query;
  const filter = {};
  const allowedTypes = ["internship", "hackathon", "scholarship", "research", "event"];

  if (type) {
    if (!allowedTypes.includes(type)) {
      return res.status(400).json({ message: "Invalid opportunity type" });
    }
    filter.type = type;
  }

  if (q) {
    const escaped = String(q).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [
      { title: regex },
      { description: regex },
      { organization: regex },
      { tags: regex }
    ];
  }

  const opportunities = await Opportunity.find(filter)
    .populate("createdBy", "name")
    .sort({ createdAt: -1 });

  res.json(opportunities);
}));

// Get one opportunity.
router.get("/opportunities/:id", asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid opportunity ID" });

  const opportunity = await Opportunity.findById(req.params.id)
    .populate("createdBy", "name")
    .populate("comments.author", "name");

  if (!opportunity) return res.status(404).json({ message: "Opportunity not found" });
  res.json(opportunity);
}));

// Create an opportunity (organizer only).
router.post("/opportunities", auth, organizerOnly, asyncHandler(async (req, res) => {
  const { title, description, type, organization, location, deadline, tags } = req.body || {};
  if (!title || !description || !type || !organization || !deadline) {
    return res.status(400).json({ message: "Please fill all required fields" });
  }

  const allowedTypes = ["internship", "hackathon", "scholarship", "research", "event"];
  if (!allowedTypes.includes(type)) return res.status(400).json({ message: "Invalid opportunity type" });

  const deadlineDate = new Date(deadline);
  if (Number.isNaN(deadlineDate.getTime())) return res.status(400).json({ message: "Invalid deadline" });
  if (tags !== undefined && !Array.isArray(tags)) {
    return res.status(400).json({ message: "Tags must be an array" });
  }

  const opportunity = await Opportunity.create({
    title: String(title).trim(),
    description: String(description).trim(),
    type,
    organization: String(organization).trim(),
    location: location ? String(location).trim() : "Remote",
    deadline: deadlineDate,
    tags: (tags || []).map(tag => String(tag).trim()).filter(Boolean),
    createdBy: req.user.id
  });

  res.status(201).json(opportunity);
}));

// Delete an organizer's own opportunity and its applications.
router.delete("/opportunities/:id", auth, organizerOnly, asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid opportunity ID" });

  const opportunity = await Opportunity.findById(req.params.id);
  if (!opportunity) return res.status(404).json({ message: "Opportunity not found" });
  if (String(opportunity.createdBy) !== req.user.id) {
    return res.status(403).json({ message: "You cannot delete this opportunity" });
  }

  await Application.deleteMany({ opportunity: opportunity._id });
  await opportunity.deleteOne();
  res.json({ message: "Opportunity and related applications deleted" });
}));

// Add a discussion comment.
router.post("/opportunities/:id/comments", auth, asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid opportunity ID" });

  const text = String(req.body?.text || "").trim();
  if (!text || text.length > 2000) {
    return res.status(400).json({ message: "Comment must contain 1 to 2000 characters" });
  }

  const opportunity = await Opportunity.findById(req.params.id);
  if (!opportunity) return res.status(404).json({ message: "Opportunity not found" });

  opportunity.comments.push({ author: req.user.id, authorName: req.user.name, text });
  await opportunity.save();

  res.status(201).json({
    message: "Comment posted successfully",
    comment: opportunity.comments[opportunity.comments.length - 1]
  });
}));

// Apply to an opportunity (student only).
router.post("/opportunities/:id/apply", auth, asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid opportunity ID" });
  if (req.user.role !== "student") return res.status(403).json({ message: "Only students can apply" });

  const opportunity = await Opportunity.findById(req.params.id);
  if (!opportunity) return res.status(404).json({ message: "Opportunity not found" });
  if (String(opportunity.createdBy) === req.user.id) {
    return res.status(403).json({ message: "You cannot apply to your own opportunity" });
  }
  if (new Date(opportunity.deadline) <= new Date()) {
    return res.status(400).json({ message: "Applications are closed" });
  }

  const application = await Application.create({
    opportunity: opportunity._id,
    applicant: req.user.id,
    message: String(req.body?.message || "").trim()
  });
  res.status(201).json({ message: "Application submitted successfully", application });
}));

// Organizer views applicants for their own opportunity.
router.get("/opportunities/:id/applications", auth, organizerOnly, asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid opportunity ID" });

  const opportunity = await Opportunity.findById(req.params.id);
  if (!opportunity) return res.status(404).json({ message: "Opportunity not found" });
  if (String(opportunity.createdBy) !== req.user.id) {
    return res.status(403).json({ message: "You cannot view these applications" });
  }

  const applications = await Application.find({ opportunity: opportunity._id })
    .populate("applicant", "name email")
    .sort({ createdAt: -1 });
  res.json(applications);
}));

// Student views their applications.
router.get("/applications/mine", auth, asyncHandler(async (req, res) => {
  const applications = await Application.find({ applicant: req.user.id })
    .populate("opportunity", "title organization deadline")
    .sort({ createdAt: -1 });
  res.json(applications);
}));

// Organizer accepts or rejects an application to their own opportunity.
router.patch("/applications/:id", auth, organizerOnly, asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid application ID" });

  const status = req.body?.status;
  if (!["accepted", "rejected"].includes(status)) {
    return res.status(400).json({ message: "Status must be accepted or rejected" });
  }

  const application = await Application.findById(req.params.id);
  if (!application) return res.status(404).json({ message: "Application not found" });

  const opportunity = await Opportunity.findById(application.opportunity);
  if (!opportunity || String(opportunity.createdBy) !== req.user.id) {
    return res.status(403).json({ message: "You cannot update this application" });
  }

  application.status = status;
  await application.save();
  res.json({ message: "Application status updated", application });
}));

module.exports = router;
