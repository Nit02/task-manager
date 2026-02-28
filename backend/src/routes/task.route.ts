import { Router } from "express";
import { getAllTasks, getTaskById, createTask, updateTask, deleteTask, toggleTaskStatus } from "../controllers/task.controller";

const taskRouter = Router();

taskRouter.get("/", getAllTasks);
taskRouter.get("/:id", getTaskById);
taskRouter.post("/", createTask);
taskRouter.patch("/:id", updateTask);
taskRouter.delete("/:id", deleteTask);
taskRouter.patch("/:id/toggle", toggleTaskStatus);

export default taskRouter;