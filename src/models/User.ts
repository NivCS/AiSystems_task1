import { model, Schema } from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON';
import { CASE_INSENSITIVE } from './validators';

export const ROLES = ['user', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export interface IUser {
  username: string;
  email: string;
  /** bcrypt hash. Plain-password rules (8-72 chars, letter + digit) live in request validation. */
  passwordHash: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      match: [/^[a-zA-Z0-9_]+$/, '{PATH} may contain only letters, digits and underscores'],
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, '{PATH} must be a valid email address'],
    },
    // Excluded from queries by default; auth code opts in with .select('+passwordHash').
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'user' },
  },
  { timestamps: true, collection: 'users' },
);

userSchema.index({ username: 1 }, { unique: true, collation: CASE_INSENSITIVE });
userSchema.index({ email: 1 }, { unique: true });
userSchema.plugin(toJSONPlugin, { hide: ['passwordHash'] });

export const User = model<IUser>('User', userSchema);
