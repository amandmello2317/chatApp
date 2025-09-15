import { generateToken } from "../config/generateToken.js";
import { publishToQueue } from "../config/rabbitmq.js";
import TryCatch from "../config/TryCatch.js";
import { redisClient } from "../index.js";
import type { AuthenticatedRequest } from "../middleware/isAuth.js";
import { User } from "../models/User.js";

export const loginUser = TryCatch(async (req, res) => {
    console.log("here");
    


    const { email } = req.body
    const rateLimitKey = `otp:ratelimit:${email}`

    const ratelimit = await redisClient.get(rateLimitKey)
    // console.log(ratelimit);


    if (ratelimit) {
        res.status(429).json({
            message: "Too many requests. Please wait before requesting a new OTP."
        })
        return
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString()

    const otpKey = `otp:${email}`
    await redisClient.set(otpKey, otp, {
        EX: 300,
    })

    await redisClient.set(rateLimitKey, "true", {
        EX: 60
    })
console.log(email);

    const message = {
        to: email,
        subject: "Your OTP Code",
        text: `Your OTP code is ${otp}`
    }

    await publishToQueue("send-otp", message)
    res.status(200).json({
        message: "OTP sent successfully"
    })
})

export const verifyUser = TryCatch(async (req, res) => {
    const { email, otp } = req.body
    if (!email || !otp) {
        return res.status(400).json({
            message: "Email and OTP are required"
        })
    }
    const otpKey = `otp:${email}`
    const storedOtp = await redisClient.get(otpKey)
    // console.log(otp);

    // console.log(storedOtp);


    if (!storedOtp || storedOtp !== otp) {
        return res.status(400).json({
            message: "Invalid OTP or expired"
        })
    }

    await redisClient.del(otpKey)
    let user = await User.findOne({ email })
    if (!user) {
        const name = email.slice(0, 8)
        user = await User.create({ name, email })
    }

    const token = generateToken(user)

    res.json({
        message: "User verified successfully",
        token
    })

})

export const myProfile = TryCatch(async (req: AuthenticatedRequest, res) => {
    const user = req.user
    res.json({
        user
    })
})

export const updateProfile = TryCatch(async (req: AuthenticatedRequest, res) => {
    const { name } = req.body
    const user = await User.findById(req.user?._id)

    if (!user) {
        return res.status(404).json({
            message: "User not found"
        })
    }
    if (name) {
        user.name = name
    }

    await user.save()

    const token = generateToken(user)

    res.json({
        message: "Profile updated successfully",
        user,
        token
    })
})

export const getAllUsers = TryCatch(async (req: AuthenticatedRequest, res) => {
    const users = await User.find()
    res.json({
        users
    })
})

export const getAUser = TryCatch(async (req, res) => {
    const user = await User.findById(req.params.id)
    if (!user) {
        return res.status(404).json({
            message: "User not found"
        })
    }
    res.json({
        user
    })
})
