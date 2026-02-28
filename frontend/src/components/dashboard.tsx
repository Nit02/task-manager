"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import {
    Loader2,
    Plus,
    Search,
    LogOut,
    CheckCircle2,
    Circle,
    Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

type TaskStatus = "PENDING" | "COMPLETED";

interface Task {
    id: string;
    title: string;
    description?: string;
    status: TaskStatus;
}

export default function Dashboard() {
    const router = useRouter();

    const [tasks, setTasks] = useState<Task[]>([]);
    const [title, setTitle] = useState("");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<
        "ALL" | TaskStatus
    >("ALL");
    const [loading, setLoading] = useState(false);
    const [creating, setCreating] = useState(false);

    const token =
        typeof window !== "undefined"
            ? localStorage.getItem("accessToken")
            : null;

    const fetchTasks = async () => {
        try {
            setLoading(true);

            const queryParams = new URLSearchParams();

            if (search) queryParams.append("search", search);
            if (statusFilter !== "ALL")
                queryParams.append("status", statusFilter);

            const res = await axios.get(
                `${process.env.NEXT_PUBLIC_API_URL}/tasks?${queryParams.toString()}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                    withCredentials: true,
                }
            );

            setTasks(res.data.tasks);
        } catch {
            toast.error("Failed to fetch tasks");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchTasks();
    }, [search, statusFilter]);

    const handleCreate = async () => {
        if (!title) return;

        try {
            setCreating(true);

            await axios.post(
                `${process.env.NEXT_PUBLIC_API_URL}/tasks`,
                { title },
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            toast.success("Task created 🎉");
            setTitle("");
            fetchTasks();
        } catch {
            toast.error("Failed to create task");
        } finally {
            setCreating(false);
        }
    };

    const toggleTask = async (id: string) => {
        try {
            await axios.patch(
                `${process.env.NEXT_PUBLIC_API_URL}/tasks/${id}/toggle`,
                {},
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            fetchTasks();
        } catch {
            toast.error("Failed to update task");
        }
    };

    const deleteTask = async (id: string) => {
        try {
            await axios.delete(
                `${process.env.NEXT_PUBLIC_API_URL}/tasks/${id}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            toast.success("Task deleted");
            fetchTasks();
        } catch {
            toast.error("Failed to delete task");
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("accessToken");
        router.push("/login");
    };

    return (
        <div className="min-h-screen bg-gradient-to-br 
      from-indigo-100 via-purple-100 to-pink-100 p-6">

            <div className="max-w-3xl mx-auto">

                {/* Header */}
                <div className="flex justify-between items-center mb-6">
                    <h1 className="text-2xl font-semibold text-gray-800">
                        Task Dashboard
                    </h1>

                    <Button
                        onClick={handleLogout}
                        className="rounded-xl bg-red-500 hover:bg-red-600 text-white"
                    >
                        <LogOut className="h-4 w-4 mr-2" />
                        Logout
                    </Button>
                </div>

                <Card className="rounded-3xl shadow-xl border-0 bg-white/80 backdrop-blur-md">
                    <CardContent className="p-6 space-y-6">

                        {/* Create Task */}
                        <div className="flex gap-3">
                            <Input
                                placeholder="New Task..."
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                className="rounded-xl"
                            />
                            <Button
                                onClick={handleCreate}
                                disabled={creating}
                                className="rounded-xl bg-gradient-to-r 
                from-indigo-500 to-purple-500 text-white"
                            >
                                {creating ? (
                                    <Loader2 className="animate-spin h-4 w-4" />
                                ) : (
                                    <Plus className="h-4 w-4" />
                                )}
                            </Button>
                        </div>

                        {/* Search */}
                        <div className="relative">
                            <Search className="absolute left-3 top-3 h-4 w-4 text-indigo-400" />
                            <Input
                                placeholder="Search tasks..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="pl-10 rounded-xl"
                            />
                        </div>

                        {/* Status Filter */}
                        <div className="flex justify-center">
                            <div className="flex bg-white/60 backdrop-blur-md p-1 rounded-2xl shadow-inner border border-white/40">
                                {["ALL", "PENDING", "COMPLETED"].map((status) => {
                                    const isActive = statusFilter === status;

                                    return (
                                        <button
                                            key={status}
                                            onClick={() =>
                                                setStatusFilter(status as "ALL" | TaskStatus)
                                            }
                                            className={`px-5 py-2 text-sm font-medium rounded-xl transition-all duration-300
            ${isActive
                                                    ? "bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md"
                                                    : "text-gray-600 hover:text-indigo-600"
                                                }
          `}
                                        >
                                            {status}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Task List */}
                        {loading ? (
                            <div className="flex justify-center">
                                <Loader2 className="animate-spin h-6 w-6 text-indigo-500" />
                            </div>
                        ) : tasks.length === 0 ? (
                            <p className="text-center text-gray-500">
                                No tasks found
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {tasks.map((task) => (
                                    <div
                                        key={task.id}
                                        className="flex justify-between items-center 
                      p-4 bg-white rounded-2xl shadow-sm"
                                    >
                                        <div
                                            className="flex items-center gap-3 cursor-pointer"
                                            onClick={() => toggleTask(task.id)}
                                        >
                                            {task.status === "COMPLETED" ? (
                                                <CheckCircle2 className="text-green-500" />
                                            ) : (
                                                <Circle className="text-gray-400" />
                                            )}

                                            <span
                                                className={`${task.status === "COMPLETED"
                                                        ? "line-through text-gray-400"
                                                        : "text-gray-800"
                                                    }`}
                                            >
                                                {task.title}
                                            </span>
                                        </div>

                                        <Trash2
                                            onClick={() => deleteTask(task.id)}
                                            className="h-4 w-4 text-red-400 cursor-pointer hover:text-red-600"
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}