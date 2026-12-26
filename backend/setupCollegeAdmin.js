const { auth } = require("./config/firebaseAdmin");

async function setupCollegeAdmin() {
    try {
        const uid = process.argv[2];

        if (!uid) {
            throw new Error("Please provide the admin UID.");
        }

        const user = await auth.getUser(uid);

        await auth.setCustomUserClaims(uid, {
            ...user.customClaims,
            role: "Admin",
            adminType: "College"
        });

        console.log("College Admin role assigned successfully!");
        console.log("Admin email:", user.email);

    } catch (error) {
        console.error("Error:", error.message);
    }
}

setupCollegeAdmin();