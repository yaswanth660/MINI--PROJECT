const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { verifyFirebaseToken } = require("./middleware/authMiddleware");

const app = express();
app.disable("x-powered-by");

// Restrict CORS to explicitly allowed origins via CORS_ORIGIN (comma-separated).
// Defaults to local Vite dev server only outside production.
const isProduction = process.env.NODE_ENV === "production";
const configuredOrigins = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const allowedOrigins =
    configuredOrigins.length > 0
        ? configuredOrigins
        : isProduction
            ? []
            : ["http://localhost:5173", "http://127.0.0.1:5173"];

app.use(
    cors({
        origin: (origin, callback) => {
            // Allow non-browser health checks with no Origin header
            if (!origin) return callback(null, true);
            if (allowedOrigins.includes(origin)) return callback(null, true);
            return callback(new Error("Not allowed by CORS"));
        },
        methods: ["GET", "POST", "PATCH", "PUT", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"]
    })
);

app.use(express.json({ limit: "100kb" }));

app.get("/", (_req, res) => {
    res.send("Complaint Management Backend is running!");
});

app.get("/api/health", (_req, res) => {
    res.json({
        success: true,
        message: "Backend API is working successfully"
    });
});

// Protected route demonstrating Firebase Admin ID token verification
app.get("/api/auth/me", verifyFirebaseToken, (req, res) => {
    res.json({
        success: true,
        user: {
            uid: req.user.uid,
            email: req.user.email || null,
            role: req.user.role || null,
            adminType: req.user.adminType || null
        }
    });
});

// 404 handler for unknown API routes
app.use((_req, res) => {
    res.status(404).json({
        success: false,
        message: "API endpoint not found."
    });
});

// Centralized error handler (never expose internal stack traces in production)
app.use((err, _req, res, _next) => {
    if (err?.message === "Not allowed by CORS") {
        return res.status(403).json({
            success: false,
            message: "Origin is not allowed by CORS policy."
        });
    }

    console.error("Server error:", err?.message || err);
    return res.status(500).json({
        success: false,
        message: isProduction ? "Internal server error." : err?.message || "Internal server error."
    });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Backend running at http://localhost:${PORT}`);
});
