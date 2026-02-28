import { Router } from "express";
import { userRegister, userLogin, refreshAccessToken, userLogout } from "../controllers/auth.controller";

const authRouter = Router();

authRouter.post("/register", userRegister);
authRouter.post("/login", userLogin);
authRouter.post("/refresh", refreshAccessToken);
authRouter.post("/logout", userLogout);

export default authRouter;