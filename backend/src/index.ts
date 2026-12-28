import express, { Request, Response, NextFunction } from "express";
import { clerkMiddleware, getAuth } from "@clerk/express";
import cors from "cors";
import dotenv from "dotenv";

import postRoutes from "./routes/posts";
import commentRoutes from "./routes/comments";
import sectionRoutes from "./routes/sections";
import userRoutes from "./routes/users";
import recordingRoutes from "./routes/recordings";
import { pendingMigrations } from "./migrations";
import { localFiles } from "./storage/local";
import { requireUser } from "./middleware/syncUser";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// Recordings kept on this computer while developing; these addresses carry their own signature
if (!process.env.R2_BUCKET && process.env.NODE_ENV !== "production") app.use("/files", localFiles);

// 🔑 Clerk middleware
app.use(clerkMiddleware());

// Routes
app.use("/posts", postRoutes);
app.use("/comments", commentRoutes);
app.use("/sections", sectionRoutes);
app.use("/users", userRoutes);
app.use("/recordings", recordingRoutes);

// Example protected route
app.get("/protected", requireUser, (req: any, res: Response) => {
  const { userId } = getAuth(req);
  res.json({ message: "You are authenticated", userId });
});

// Error handler
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: err.message || "Internal Server Error" });
});

const PORT = Number(process.env.PORT) || 5001;
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));

pendingMigrations()
  .then((pending) => {
    if (pending.length)
      console.error(`\n⚠️  The database is missing updates: ${pending.join(", ")}\n   Run: npm run migrate\n`);
  })
  .catch((err) => console.error("Could not check the database:", err.message));
