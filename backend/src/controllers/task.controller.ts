import { Request, Response } from "express";
import { asyncHandler } from "../utils/async-handler";
import { ApiError } from "../utils/api-error";
import { HTTP_STATUS } from "../utils/http-status";
import prisma from "../db/prisma";
import { TaskStatus } from "@prisma/client";

interface AuthReq extends Request {
  user?: { id: string };      // adjust to whatever your auth middleware sets
}

/* ------------------------------------------------------------------ */
/*  GET /tasks                                                          */
/*  Supports: pagination, filtering by status, searching by title      */
/* ------------------------------------------------------------------ */
const getAllTasks = asyncHandler(
    async (req: AuthReq, res: Response): Promise<void> => {
        const userId = req.user?.id;

        /* ---- Parse pagination params with safe defaults ---- */
        const page = Math.max(1, parseInt(req.query.page as string) || 1);
        const limit = Math.min(
            50,
            Math.max(1, parseInt(req.query.limit as string) || 10)
        );
        const skip = (page - 1) * limit;

        /* ---- Parse optional filter and search params ---- */
        const status = req.query.status as string | undefined;
        const search = req.query.search as string | undefined;

        /* ---- Validate status value if provided ---- */
        if (status && !Object.values(TaskStatus).includes(status as TaskStatus)) {
            throw new ApiError(
                HTTP_STATUS.BAD_REQUEST,
                `Invalid status value. Allowed values: ${Object.values(TaskStatus).join(", ")}`
            );
        }

        /* ---- Build dynamic where clause ---- */
        const whereClause = {
            userId,
            ...(status && { status: status as TaskStatus }),
            ...(search && {
                title: {
                    contains: search.trim(),
                    mode: "insensitive" as const,
                },
            }),
        };

        /* ---- Run count and data fetch in parallel for performance ---- */
        const [totalCount, tasks] = await Promise.all([
            prisma.task.count({ where: whereClause }),
            prisma.task.findMany({
                where: whereClause,
                orderBy: { createdAt: "desc" },
                skip,
                take: limit,
                select: {
                    id: true,
                    title: true,
                    description: true,
                    status: true,
                    createdAt: true,
                    updatedAt: true,
                },
            }),
        ]);

        /* ---- Calculate pagination metadata ---- */
        const totalPages = Math.ceil(totalCount / limit);
        const hasNextPage = page < totalPages;
        const hasPrevPage = page > 1;

        res.status(HTTP_STATUS.OK).json({
            success: true,
            message: "Tasks fetched successfully.",
            data: {
                tasks,
                pagination: {
                    totalCount,
                    totalPages,
                    currentPage: page,
                    limit,
                    hasNextPage,
                    hasPrevPage,
                },
            },
        });
    }
);

/* ------------------------------------------------------------------ */
/*  GET /tasks/:id                                                      */
/* ------------------------------------------------------------------ */
const getTaskById = asyncHandler(
    async (req: AuthReq, res: Response): Promise<void> => {
        const userId = req.user?.id;
        const { id } = req.params as { id: string };

        /* ---- Fetch task and ensure it belongs to the requesting user ---- */
        const task = await prisma.task.findUnique({
            where: { id },
            select: {
                id: true,
                title: true,
                description: true,
                status: true,
                userId: true,
                createdAt: true,
                updatedAt: true,
            },
        });

        if (!task) {
            throw new ApiError(HTTP_STATUS.NOT_FOUND, "Task not found.");
        }

        /* ---- Prevent users from accessing other users' tasks ---- */
        if (task.userId !== userId) {
            throw new ApiError(
                HTTP_STATUS.FORBIDDEN,
                "You do not have permission to access this task."
            );
        }

        res.status(HTTP_STATUS.OK).json({
            success: true,
            message: "Task fetched successfully.",
            data: { task },
        });
    }
);

/* ------------------------------------------------------------------ */
/*  POST /tasks                                                         */
/* ------------------------------------------------------------------ */
const createTask = asyncHandler(
    async (req: AuthReq, res: Response): Promise<void> => {
        const userId = req.user?.id;
        const { title, description } = req.body;

        /* ---- Validate required fields ---- */
        if (!title || title.trim() === "") {
            throw new ApiError(
                HTTP_STATUS.BAD_REQUEST,
                "Task title is required and must not be empty."
            );
        }

        /* ---- Enforce reasonable title length ---- */
        if (title.trim().length > 255) {
            throw new ApiError(
                HTTP_STATUS.BAD_REQUEST,
                "Task title must not exceed 255 characters."
            );
        }

        /* ---- Create task — status defaults to PENDING per schema ---- */
        const task = await prisma.task.create({
            data: {
                title: title.trim(),
                description: description?.trim() || null,
                userId: userId!,
            },
            select: {
                id: true,
                title: true,
                description: true,
                status: true,
                createdAt: true,
                updatedAt: true,
            },
        });

        res.status(HTTP_STATUS.CREATED).json({
            success: true,
            message: "Task created successfully.",
            data: { task },
        });
    }
);

/* ------------------------------------------------------------------ */
/*  PATCH /tasks/:id                                                    */
/* ------------------------------------------------------------------ */
const updateTask = asyncHandler(
    async (req: AuthReq, res: Response): Promise<void> => {
        const userId = req.user?.id;
        const { id } = req.params as { id: string };
        const { title, description, status } = req.body;

        /* ---- Ensure at least one field is being updated ---- */
        if (
            title === undefined &&
            description === undefined &&
            status === undefined
        ) {
            throw new ApiError(
                HTTP_STATUS.BAD_REQUEST,
                "At least one field (title, description, status) must be provided to update."
            );
        }

        /* ---- Validate title if provided ---- */
        if (title !== undefined) {
            if (title.trim() === "") {
                throw new ApiError(
                    HTTP_STATUS.BAD_REQUEST,
                    "Task title must not be empty."
                );
            }
            if (title.trim().length > 255) {
                throw new ApiError(
                    HTTP_STATUS.BAD_REQUEST,
                    "Task title must not exceed 255 characters."
                );
            }
        }

        /* ---- Validate status value if provided ---- */
        if (
            status !== undefined &&
            !Object.values(TaskStatus).includes(status as TaskStatus)
        ) {
            throw new ApiError(
                HTTP_STATUS.BAD_REQUEST,
                `Invalid status value. Allowed values: ${Object.values(TaskStatus).join(", ")}`
            );
        }

        /* ---- Check task exists and belongs to user ---- */
        const existingTask = await prisma.task.findUnique({
            where: { id },
        });

        if (!existingTask) {
            throw new ApiError(HTTP_STATUS.NOT_FOUND, "Task not found.");
        }

        if (existingTask.userId !== userId) {
            throw new ApiError(
                HTTP_STATUS.FORBIDDEN,
                "You do not have permission to update this task."
            );
        }

        /* ---- Build partial update object — only include provided fields ---- */
        const updateData: {
            title?: string;
            description?: string | null;
            status?: TaskStatus;
        } = {};

        if (title !== undefined) updateData.title = title.trim();
        if (description !== undefined)
            updateData.description = description?.trim() || null;
        if (status !== undefined) updateData.status = status as TaskStatus;

        const updatedTask = await prisma.task.update({
            where: { id },
            data: updateData,
            select: {
                id: true,
                title: true,
                description: true,
                status: true,
                createdAt: true,
                updatedAt: true,
            },
        });

        res.status(HTTP_STATUS.OK).json({
            success: true,
            message: "Task updated successfully.",
            data: { task: updatedTask },
        });
    }
);

/* ------------------------------------------------------------------ */
/*  DELETE /tasks/:id                                                   */
/* ------------------------------------------------------------------ */
const deleteTask = asyncHandler(
    async (req: AuthReq, res: Response): Promise<void> => {
        const userId = req.user?.id;
        const { id } = req.params as { id: string };

        /* ---- Check task exists and belongs to user ---- */
        const existingTask = await prisma.task.findUnique({
            where: { id },
        });

        if (!existingTask) {
            throw new ApiError(HTTP_STATUS.NOT_FOUND, "Task not found.");
        }

        if (existingTask.userId !== userId) {
            throw new ApiError(
                HTTP_STATUS.FORBIDDEN,
                "You do not have permission to delete this task."
            );
        }

        await prisma.task.delete({ where: { id } });

        res.status(HTTP_STATUS.OK).json({
            success: true,
            message: "Task deleted successfully.",
        });
    }
);

/* ------------------------------------------------------------------ */
/*  PATCH /tasks/:id/toggle                                             */
/*  Toggles status between PENDING and COMPLETED                       */
/* ------------------------------------------------------------------ */
const toggleTaskStatus = asyncHandler(
    async (req: AuthReq, res: Response): Promise<void> => {
        const userId = req.user?.id;
        const { id } = req.params as { id: string };

        /* ---- Check task exists and belongs to user ---- */
        const existingTask = await prisma.task.findUnique({
            where: { id },
        });

        if (!existingTask) {
            throw new ApiError(HTTP_STATUS.NOT_FOUND, "Task not found.");
        }

        if (existingTask.userId !== userId) {
            throw new ApiError(
                HTTP_STATUS.FORBIDDEN,
                "You do not have permission to modify this task."
            );
        }

        /* ---- Flip the status ---- */
        const newStatus =
            existingTask.status === TaskStatus.PENDING
                ? TaskStatus.COMPLETED
                : TaskStatus.PENDING;

        const updatedTask = await prisma.task.update({
            where: { id },
            data: { status: newStatus },
            select: {
                id: true,
                title: true,
                description: true,
                status: true,
                createdAt: true,
                updatedAt: true,
            },
        });

        res.status(HTTP_STATUS.OK).json({
            success: true,
            message: `Task marked as ${newStatus.toLowerCase()}.`,
            data: { task: updatedTask },
        });
    }
);

export {
    getAllTasks,
    getTaskById,
    createTask,
    updateTask,
    deleteTask,
    toggleTaskStatus,
};