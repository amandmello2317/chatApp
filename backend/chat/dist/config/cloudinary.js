import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';
dotenv.config();
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME || "fitfusioncloud",
    api_key: process.env.CLOUDINARY_API_KEY || "445726281884958",
    api_secret: process.env.CLOUDINARY_API_SECRET || "JFCZi5cu2aoeTVhVmWKXNxcLIHg"
});
export default cloudinary;
//# sourceMappingURL=cloudinary.js.map