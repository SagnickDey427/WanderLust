if (process.env.NODE_ENV !== 'production') {
    require("dotenv").config();
}

const mongoose = require("mongoose");
const MongoStore = require('connect-mongo').default;
const createApp = require("./app.js");

const dbUrl = process.env.ATLASDB_URL;
const port = process.env.PORT || 8080;

async function startServer() {
    await mongoose.connect(dbUrl);
    console.log("Connected to DB successfully.");

    const store = MongoStore.create({
        mongoUrl: dbUrl,
        crypto: {
            secret: process.env.SECRET,
        },
        touchAfter: 24 * 3600,
    });

    store.on("error", (err) => {
        console.error("An error occurred with the Mongo session store:", err);
    });

    const app = createApp({ sessionStore: store });
    return app.listen(port, () => {
        console.log(`Listening to port: ${port}`);
    });
}

if (require.main === module) {
    startServer().catch((err) => {
        console.error("Failed to start server:", err);
        process.exitCode = 1;
    });
}

module.exports = startServer;
