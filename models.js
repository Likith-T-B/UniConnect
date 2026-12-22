const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const { Schema, model } = mongoose;

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  password: { type: String, required: true, minlength: 6, maxlength: 128, select: false },
  role: { type: String, enum: ["student", "organizer"], default: "student" }
}, { timestamps: true });

userSchema.pre("save", async function () {
  if (this.isModified("password")) {
    this.password = await bcrypt.hash(this.password, 12);
  }
});

userSchema.methods.comparePassword = function (plainPassword) {
  return bcrypt.compare(plainPassword, this.password);
};

userSchema.set("toJSON", {
  transform(doc, ret) {
    delete ret.password;
    delete ret.__v;
    return ret;
  }
});

const opportunitySchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 150 },
  description: { type: String, required: true, trim: true, maxlength: 10000 },
  type: {
    type: String,
    required: true,
    enum: ["internship", "hackathon", "scholarship", "research", "event"]
  },
  organization: { type: String, required: true, trim: true, maxlength: 150 },
  location: { type: String, default: "Remote", trim: true, maxlength: 150 },
  deadline: { type: Date, required: true },
  tags: { type: [String], default: [] },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  comments: [{
    author: { type: Schema.Types.ObjectId, ref: "User" },
    authorName: { type: String, trim: true },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    createdAt: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

opportunitySchema.index({ title: "text", description: "text", tags: "text" });

const applicationSchema = new Schema({
  opportunity: { type: Schema.Types.ObjectId, ref: "Opportunity", required: true },
  applicant: { type: Schema.Types.ObjectId, ref: "User", required: true },
  message: { type: String, default: "", maxlength: 1000 },
  status: { type: String, enum: ["pending", "accepted", "rejected"], default: "pending" }
}, { timestamps: true });

applicationSchema.index({ opportunity: 1, applicant: 1 }, { unique: true });

module.exports = {
  User: model("User", userSchema),
  Opportunity: model("Opportunity", opportunitySchema),
  Application: model("Application", applicationSchema)
};
