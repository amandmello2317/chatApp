import express from "express";
import { getAllUsers, getAUser, loginUser, myProfile, updateProfile, verifyUser } from "../controllers/user.js";
import { isAuth } from "../middleware/isAuth.js";
const router = express.Router();
router.post("/login", loginUser);
router.post("/verifyUser", verifyUser);
router.get("/me", isAuth, myProfile);
router.get("/user/all", isAuth, getAllUsers);
router.get("/user/:id", getAUser);
router.post("/user/update", isAuth, updateProfile);
export default router;
//# sourceMappingURL=user.js.map