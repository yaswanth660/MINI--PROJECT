const { auth } = require("../config/firebaseAdmin");

/**
 * Verifies a Firebase ID token passed in the Authorization: Bearer <token> header.
 * Attaches decoded claims to req.user.
 */
async function verifyFirebaseToken(req, res, next) {
    const authHeader = req.headers.authorization || "";

    if (!authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Missing or invalid Authorization header."
        });
    }

    const idToken = authHeader.slice("Bearer ".length).trim();

    if (!idToken) {
        return res.status(401).json({
            success: false,
            message: "Authentication token is empty."
        });
    }

    try {
        const decodedToken = await auth.verifyIdToken(idToken, true);
        req.user = decodedToken;
        return next();
    } catch (err) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication token."
        });
    }
}

module.exports = { verifyFirebaseToken };
