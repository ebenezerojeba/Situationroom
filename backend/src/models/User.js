import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ROLE_LIST } from '../config/roles.js';
import env from '../config/env.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLE_LIST, required: true, index: true },
    phone: { type: String, trim: true, select: false },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    assignedLga: { type: mongoose.Schema.Types.ObjectId, ref: 'LGA', default: null },
    assignedWard: { type: mongoose.Schema.Types.ObjectId, ref: 'Ward', default: null },
    agent: { type: mongoose.Schema.Types.ObjectId, ref: 'Agent', default: null },
    lastLoginAt: Date,
    lastActivityAt: Date,
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.methods.setPassword = async function setPassword(password) {
  this.passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
};
userSchema.methods.verifyPassword = function verifyPassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};
userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('User', userSchema);
