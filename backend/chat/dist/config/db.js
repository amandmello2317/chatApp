import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();
const connectDb = async () => {
    const url = process.env.MONGO_URL;
    if (!url) {
        throw new Error("MongoDB connection URL is not defined");
    }
    try {
        await mongoose.connect(url, {
            dbName: "chat-app-microservices"
        });
        console.log("MongoDB connected successfully");
    }
    catch (error) {
        console.log("not connected");
        console.error("Error connecting to MongoDB:", error);
        process.exit(1);
    }
};
export default connectDb;
//# sourceMappingURL=db.js.map