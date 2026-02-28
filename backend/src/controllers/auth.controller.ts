import { Request, Response } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { asyncHandler } from "../utils/async-handler";
import { ApiError } from "../utils/api-error";
import { HTTP_STATUS } from "../utils/http-status";
import prisma from "../db/prisma";

/* ---- Constants ---- */
const SALT_ROUNDS = 12;
const ACCESS_TOKEN_EXPIRY = "15m";
const REFRESH_TOKEN_EXPIRY = "7d";

/* ---- Helper: Generate Access Token ---- */
const generateAccessToken = (userId: string): string => {
    const secret = process.env.ACCESS_TOKEN_SECRET;
    if (!secret) throw new Error("ACCESS_TOKEN_SECRET is not defined");

    return jwt.sign({ userId }, secret, { expiresIn: ACCESS_TOKEN_EXPIRY });
};

/* ---- Helper: Generate Refresh Token ---- */
const generateRefreshToken = (userId: string): string => {
    const secret = process.env.REFRESH_TOKEN_SECRET;
    if (!secret) throw new Error("REFRESH_TOKEN_SECRET is not defined");

    return jwt.sign({ userId }, secret, { expiresIn: REFRESH_TOKEN_EXPIRY });
};

/* ---- Helper: Cookie Options ---- */
const refreshTokenCookieOptions = {
    httpOnly: true,      // not accessible via JS — prevents XSS
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
};

/* ------------------------------------------------------------------ */
/*  POST /auth/register                                                 */
/* ------------------------------------------------------------------ */
const userRegister = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        const { name, email, password } = req.body;

        /* ---- Validate required fields ---- */
        if (
            [name, email, password].some(
                (field) => !field || field?.trim() === ""
            )
        ) {
            throw new ApiError(
                HTTP_STATUS.BAD_REQUEST,
                "All fields are required and must not be empty."
            );
        }

        /* ---- Validate email format ---- */
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            throw new ApiError(
                HTTP_STATUS.BAD_REQUEST,
                "Please provide a valid email address."
            );
        }

        /* ---- Validate password strength (min 8 chars) ---- */
        if (password.trim().length < 8) {
            throw new ApiError(
                HTTP_STATUS.BAD_REQUEST,
                "Password must be at least 8 characters long."
            );
        }

        /* ---- Check if email is already registered ---- */
        const existedUser = await prisma.user.findUnique({
            where: { email: email.toLowerCase().trim() },
        });

        if (existedUser) {
            throw new ApiError(
                HTTP_STATUS.CONFLICT,
                "An account with this email already exists."
            );
        }

        /* ---- Hash password before storing ---- */
        const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

        /* ---- Create user in database ---- */
        const user = await prisma.user.create({
            data: {
                name: name.trim(),
                email: email.toLowerCase().trim(),
                password: hashedPassword,
            },
            select: {
                id: true,
                name: true,
                email: true,
                createdAt: true,
            },
        });

        /* ---- Respond — do not return password or tokens on register ---- */
        res.status(HTTP_STATUS.CREATED).json({
            success: true,
            message: "Account created successfully. Please log in.",
            data: { user },
        });
    }
);

/* ------------------------------------------------------------------ */
/*  POST /auth/login                                                    */
/* ------------------------------------------------------------------ */
const userLogin = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        const { email, password } = req.body;

        /* ---- Validate required fields ---- */
        if (
            [email, password].some(
                (field) => !field || field?.trim() === ""
            )
        ) {
            throw new ApiError(
                HTTP_STATUS.BAD_REQUEST,
                "Email and password are required."
            );
        }

        /* ---- Find user by email ---- */
        const user = await prisma.user.findUnique({
            where: { email: email.toLowerCase().trim() },
        });

        /* ---- Use a generic message to prevent user enumeration attacks ---- */
        if (!user) {
            throw new ApiError(
                HTTP_STATUS.UNAUTHORIZED,
                "Invalid email or password."
            );
        }

        /* ---- Verify password against stored hash ---- */
        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            throw new ApiError(
                HTTP_STATUS.UNAUTHORIZED,
                "Invalid email or password."
            );
        }

        /* ---- Generate token pair ---- */
        const accessToken = generateAccessToken(user.id);
        const refreshToken = generateRefreshToken(user.id);

        /* ---- Persist hashed refresh token in DB ---- */
        const hashedRefreshToken = await bcrypt.hash(refreshToken, SALT_ROUNDS);

        await prisma.user.update({
            where: { id: user.id },
            data: { refreshToken: hashedRefreshToken },
        });

        /* ---- Send refresh token as HttpOnly cookie, access token in body ---- */
        res.cookie("refreshToken", refreshToken, refreshTokenCookieOptions);

        res.status(HTTP_STATUS.OK).json({
            success: true,
            message: "Logged in successfully.",
            data: {
                accessToken,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                },
            },
        });
    }
);

/* ------------------------------------------------------------------ */
/*  POST /auth/refresh                                                  */
/* ------------------------------------------------------------------ */
const refreshAccessToken = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        /* ---- Extract refresh token from HttpOnly cookie ---- */
        const incomingRefreshToken: string | undefined =
            req.cookies?.refreshToken;

        if (!incomingRefreshToken) {
            throw new ApiError(
                HTTP_STATUS.UNAUTHORIZED,
                "Refresh token is missing. Please log in again."
            );
        }

        /* ---- Verify JWT signature and expiry ---- */
        const secret = process.env.REFRESH_TOKEN_SECRET;
        if (!secret) throw new Error("REFRESH_TOKEN_SECRET is not defined");

        let decoded: jwt.JwtPayload;

        try {
            decoded = jwt.verify(
                incomingRefreshToken,
                secret
            ) as jwt.JwtPayload;
        } catch {
            throw new ApiError(
                HTTP_STATUS.UNAUTHORIZED,
                "Invalid or expired refresh token. Please log in again."
            );
        }

        /* ---- Find user and compare stored token hash ---- */
        const user = await prisma.user.findUnique({
            where: { id: decoded.userId },
        });

        if (!user || !user.refreshToken) {
            throw new ApiError(
                HTTP_STATUS.UNAUTHORIZED,
                "Session not found. Please log in again."
            );
        }

        const isTokenValid = await bcrypt.compare(
            incomingRefreshToken,
            user.refreshToken
        );

        if (!isTokenValid) {
            /* ---- Possible token reuse attack — revoke session ---- */
            await prisma.user.update({
                where: { id: user.id },
                data: { refreshToken: null },
            });

            throw new ApiError(
                HTTP_STATUS.UNAUTHORIZED,
                "Token reuse detected. Session has been revoked. Please log in again."
            );
        }

        /* ---- Issue new token pair (rotation) ---- */
        const newAccessToken = generateAccessToken(user.id);
        const newRefreshToken = generateRefreshToken(user.id);

        const hashedNewRefreshToken = await bcrypt.hash(
            newRefreshToken,
            SALT_ROUNDS
        );

        await prisma.user.update({
            where: { id: user.id },
            data: { refreshToken: hashedNewRefreshToken },
        });

        res.cookie("refreshToken", newRefreshToken, refreshTokenCookieOptions);

        res.status(HTTP_STATUS.OK).json({
            success: true,
            message: "Access token refreshed.",
            data: { accessToken: newAccessToken },
        });
    }
);

/* ------------------------------------------------------------------ */
/*  POST /auth/logout                                                   */
/* ------------------------------------------------------------------ */
const userLogout = asyncHandler(
    async (req: Request, res: Response): Promise<void> => {
        /* ---- req.user is attached by the auth middleware ---- */
        // no filepath (place near handler)
        const userId = (req as Request & { user?: { id: string } }).user?.id;

        if (!userId) {
            throw new ApiError(
                HTTP_STATUS.UNAUTHORIZED,
                "Unauthorized. Please log in."
            );
        }

        /* ---- Invalidate refresh token in DB ---- */
        await prisma.user.update({
            where: { id: userId },
            data: { refreshToken: null },
        });

        /* ---- Clear the cookie on client side ---- */
        res.clearCookie("refreshToken", {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "strict",
        });

        res.status(HTTP_STATUS.OK).json({
            success: true,
            message: "Logged out successfully.",
        });
    }
);

export { userRegister, userLogin, refreshAccessToken, userLogout };