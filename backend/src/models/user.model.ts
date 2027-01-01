import mongoose, { Schema, type Document } from "mongoose";

export type UserRole = "admin" | "operator" | "viewer";

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  team: string;
  createdAt: Date;
  updatedAt: Date;
  toPublicJSON(): {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    team: string;
    createdAt: Date;
    updatedAt: Date;
  };
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["admin", "operator", "viewer"], default: "operator" },
    team: { type: String, default: "Platform Engineering", trim: true },
  },
  { timestamps: true }
);

userSchema.methods.toPublicJSON = function toPublicJSON(this: IUser) {
  return {
    id: this.id as string,
    name: this.name,
    email: this.email,
    role: this.role,
    team: this.team,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

export const UserModel = mongoose.model<IUser>("User", userSchema);

